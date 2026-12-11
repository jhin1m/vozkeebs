"""Chạy crawler: mặc định lặp 3 giờ một lần, `--once` chạy một lần rồi thoát."""
import argparse
import fcntl
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import images
from extract import BadAnswer, DeepSeek, LlmDown, compose
from geekhack import BOARDS, Geekhack, is_gone, news_url, parse_board, parse_news, parse_topic, topic_url, BASE, FORUM_TIME
from net import FetchError
from store import Store
from validate import build, build_without_llm

INTERVAL = 3 * 3600
# Topic làm crawler chết giữa chừng thì lần sau bỏ ảnh, rồi bỏ luôn việc đọc, để không kẹt mãi ở nó.
TRIES_WITHOUT_PHOTOS, TRIES_GIVE_UP = 3, 5
MAX_BAD_ANSWERS = 3


class RunFailed(Exception):
    pass


def log(*parts):
    print(datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), *parts, flush=True)


def iso(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def content_hash(title, posts):
    body = [title, [[p.msg_id, p.text, p.links] for p in posts]]
    return hashlib.sha256(json.dumps(body, ensure_ascii=False).encode()).hexdigest()[:12]


def result_key(title, record):
    """Những gì đổi thì admin cần xem lại. Câu chữ do LLM viết không tính, vì mỗi lần đọc nó viết một khác."""
    fields = record["fields"]
    key = [title, fields["kind"], fields["opensOn"], fields["closesOn"], record["flags"], record["incomplete"]]
    # Topic không có màu giữ khoá cũ, để lần chạy đầu sau khi thêm màu không gửi lại cả loạt mục.
    if record.get("colors"):
        key.append([[c["group"], c["base"], c["legend"]] for c in record["colors"]])
    return json.dumps(key, ensure_ascii=False)


class Crawler:
    def __init__(self, store, geekhack, llm, *, max_llm=40, max_topics=60, photos=images.collect, clock=time.time):
        self.store, self.geekhack, self.llm = store, geekhack, llm
        self.max_llm, self.max_topics, self.photos, self.clock = max_llm, max_topics, photos, clock
        self.written = 0
        self.llm_error = None

    def read_lists(self):
        seen = {}
        for board in BOARDS:
            listed = parse_board(self.geekhack.page(f"{BASE}?board={board}.0"), board)
            seen[str(board)] = len(listed)
            self.store.see(listed)
            # RSS chỉ để đối chiếu: hỏng thì trang danh sách vẫn đủ dùng.
            try:
                self.store.see([t for t in parse_news(self.geekhack.page(news_url(board)), board) if not self.store.known(t.topic_id)])
            except FetchError as error:
                log(f"RSS board {board}: {error}")
        return seen

    def read_posts(self, row):
        """Tải trang đầu và tối đa hai trang cuối. Bài đã đọc ở lần trước vẫn còn trong trạng thái."""
        topic_id = row["topic_id"]
        page = self.geekhack.page(topic_url(topic_id))
        if is_gone(page):
            return None
        first = parse_topic(page, topic_id)
        if not first.posts:
            raise ValueError("không đọc được bài đầu")
        posts, last = list(first.posts), first.offsets[-1]
        rest = [o for o in (last - 50, last) if o > 0]
        for offset in rest:
            posts += parse_topic(self.geekhack.page(topic_url(topic_id, offset)), topic_id).posts
        if last > 100 and not row["checked_at"]:
            self.store.update(topic_id, partial=1)
        # Topic đã trôi khỏi trang danh sách thì chỉ ở đây mới thấy tiêu đề mới.
        if first.title:
            self.store.update(topic_id, title=first.title)
        self.store.save_posts(topic_id, posts)
        return self.store.posts(topic_id)

    def send(self, row, record, title, author, digest, posts, with_photos):
        """Ghi một mục ra outbox. Tên mục tính từ trạng thái, nên làm lại sau khi bị ngắt vẫn ra đúng tên cũ."""
        rev = row["rev"] + 1
        name = f"{row['topic_id']}-{rev:04d}-{digest}"
        urls = list(dict.fromkeys(u for p in posts for u in p.images))
        photos = [(f"{i}.webp", data) for i, data in enumerate(self.photos(urls, self.geekhack) if with_photos else [], 1)]
        item = {"version": 1, "topicId": row["topic_id"], "rev": rev, "title": title[:300], "crawledAt": iso(self.clock()),
                **record, "photos": [file for file, _ in photos]}
        # App đời trước không nhận khoá `colors`: chỉ ghi khi có màu, để quay về image trước thì các mục khác vẫn vào được.
        if not item.get("colors"):
            item.pop("colors", None)
        self.store.write_entry(name, item, photos)
        self.written += 1
        return rev

    def process(self, row):
        topic_id, now = row["topic_id"], int(self.clock())
        tries = row["tries"] + 1
        self.store.update(topic_id, tries=tries)
        if tries >= TRIES_GIVE_UP:
            log(f"{topic_id}: bỏ sau {tries - 1} lần không đọc xong")
            values = {}
            if not row["sent_key"]:
                record = build_without_llm(row["title"], row["starter"])
                digest = hashlib.sha256(row["title"].encode()).hexdigest()[:12]
                values = {"rev": self.send(row, record, row["title"], row["starter"], digest, [], False), "sent_key": result_key(row["title"], record)}
            self.store.update(topic_id, due=0, tries=0, checked_at=now, **values)
            return

        posts = self.read_posts(row)
        if posts is None:
            log(f"{topic_id}: topic không còn xem được")
            self.store.update(topic_id, due=0, tries=0, checked_at=now)
            return
        row = self.store.db.execute("select * from topics where topic_id = ?", (topic_id,)).fetchone()
        title, author = row["title"], posts[0].author or row["starter"]
        digest = content_hash(title, posts)
        if digest == row["read_hash"]:
            self.store.update(topic_id, due=0, tries=0, checked_at=now)
            return

        waiting = self.store.read_entry(f"{topic_id}-{row['rev'] + 1:04d}-{digest}")
        if waiting:
            # Lần trước đã ghi xong mục này rồi mới bị ngắt.
            self.finish(row, waiting, title, digest, now, rev=row["rev"] + 1)
            return

        document, passages, links, cut = compose(title, posts)
        try:
            if self.llm_error:
                raise LlmDown(self.llm_error)
            record = build(self.llm.read(document), title, author, passages, links)
        except (LlmDown, BadAnswer) as error:
            bad = row["bad_answers"] + isinstance(error, BadAnswer)
            if isinstance(error, LlmDown):
                self.llm_error = str(error)
            log(f"{topic_id}: DeepSeek lỗi: {error}")
            values = {"bad_answers": bad}
            # Đã gửi bản đầy đủ từ trước thì giữ bản đó, không thay bằng bản trống.
            if not row["sent_key"]:
                record = build_without_llm(title, author)
                values |= {"rev": self.send(row, record, title, author, hashlib.sha256(f"{digest} trống".encode()).hexdigest()[:12], posts, tries < TRIES_WITHOUT_PHOTOS),
                           "sent_key": result_key(title, record)}
            if bad >= MAX_BAD_ANSWERS:
                values |= {"due": 0, "read_hash": digest, "bad_answers": 0}
            self.store.update(topic_id, tries=0, checked_at=now, **values)
            return

        if cut:
            record["flags"].append({"field": None, "text": "Bài quá dài, AI chỉ đọc một phần"})
        if row["partial"]:
            record["flags"].append({"field": None, "text": "Topic dài, crawler chưa đọc các trang ở giữa"})
        rev = row["rev"]
        if result_key(title, record) != row["sent_key"]:
            rev = self.send(row, record, title, author, digest, posts, tries < TRIES_WITHOUT_PHOTOS)
            log(f"{topic_id}: ghi mục {rev}, {record['fields']['name']}, {record['fields']['opensOn']} tới {record['fields']['closesOn']}, {len(record['flags'])} cờ")
        self.finish(row, record, title, digest, now, rev)

    def finish(self, row, record, title, digest, now, rev):
        self.store.update(row["topic_id"], due=0, tries=0, bad_answers=0, checked_at=now, rev=rev, read_hash=digest,
                          sent_key=result_key(title, record), kind=record["fields"]["kind"], closes_on=record["fields"]["closesOn"])

    def run(self):
        """Một lần chạy. Trả về số topic đọc được ở mỗi board; `RunFailed` khi coi là thất bại."""
        self.store.tidy()
        try:
            seen = self.read_lists()
        except FetchError as error:
            raise RunFailed(f"không tải được danh sách topic: {error}") from None
        if empty := [board for board, count in seen.items() if not count]:
            raise RunFailed(f"geekhack trả về 0 topic ở board {', '.join(empty)}", seen)
        self.store.wake_open_sales(datetime.fromtimestamp(self.clock(), FORUM_TIME).date(), int(self.clock()))

        failures = done = 0
        for row in self.store.due()[:self.max_topics]:
            if self.llm.calls >= self.max_llm:
                log(f"đã gọi LLM {self.llm.calls} lần, phần còn lại để lần chạy sau")
                break
            try:
                self.process(row)
                done, failures = done + 1, 0
            except (FetchError, ValueError) as error:
                failures += 1
                log(f"{row['topic_id']}: {error}")
                if isinstance(error, FetchError):
                    # Mạng hỏng không phải lỗi của topic.
                    self.store.update(row["topic_id"], tries=row["tries"])
                if failures >= 3 and (isinstance(error, FetchError) or not done):
                    raise RunFailed(f"ba topic liên tiếp không đọc được: {error}", seen) from None
        return seen


def run_once(store, make_crawler, clock=time.time):
    """Chạy một lần và ghi file trạng thái mà trang hàng chờ dùng để cảnh báo."""
    started, old = clock(), store.read_status()
    crawler, error, seen = make_crawler(), None, {}
    try:
        seen = crawler.run()
    except RunFailed as failed:
        error = failed.args[0]
        seen = failed.args[1] if len(failed.args) > 1 else {}
    except Exception as unexpected:
        error = f"lỗi không ngờ: {type(unexpected).__name__}"
        log(error, unexpected)
    failures = old.get("consecutiveFailures")
    status = {
        "version": 1,
        "lastRunAt": iso(clock()),
        "lastSuccessAt": old.get("lastSuccessAt") if error else iso(clock()),
        "consecutiveFailures": (failures if isinstance(failures, int) else 0) + 1 if error else 0,
        "topics": seen,
        "error": error,
        "llmError": crawler.llm_error,
        "written": crawler.written,
        "waiting": len(store.due()),
        "llmCalls": crawler.llm.calls,
        "estimatedCostUsd": round(crawler.llm.cost, 5),
    }
    store.write_status(status)
    log(f"{'THẤT BẠI: ' + error if error else 'xong'}; topic {seen}; ghi {crawler.written} mục; còn chờ {status['waiting']}; "
        f"gọi LLM {crawler.llm.calls} lần, khoảng ${crawler.llm.cost:.4f}; {clock() - started:.0f} giây")
    return error is None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="chạy một lần rồi thoát")
    options = parser.parse_args()
    root = Path(os.environ.get("CRAWLER_DATA", "data"))
    root.mkdir(parents=True, exist_ok=True)
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()

    def number(name, default):
        return float(os.environ.get(name) or default)

    def make_crawler():
        # Mặc định là giá giờ cao điểm của deepseek-flash tháng 12/2026, nên con số ước tính thường cao hơn thật.
        prices = number("DEEPSEEK_PRICE_INPUT", 0.3), number("DEEPSEEK_PRICE_CACHED", 0.006), number("DEEPSEEK_PRICE_OUTPUT", 1.2)
        llm = DeepSeek(key, os.environ.get("DEEPSEEK_MODEL") or "deepseek-flash", prices)
        return Crawler(store, Geekhack(), llm, max_llm=int(number("MAX_LLM_CALLS", 40)), max_topics=int(number("MAX_TOPICS", 60)))

    store = Store(root)
    lock = open(root / "run.lock", "a")
    while True:
        if not options.once:
            # Tính từ lần chạy trước, để container khởi động lại liên tục cũng không dội vào geekhack.
            while (wait := (root / "run.lock").stat().st_mtime + INTERVAL - time.time()) > 0 and store.read_status():
                time.sleep(min(wait, 60))
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            if options.once:
                sys.exit("Crawler đang chạy ở nơi khác.")
            time.sleep(60)
            continue
        os.utime(root / "run.lock")
        ok = run_once(store, make_crawler)
        fcntl.flock(lock, fcntl.LOCK_UN)
        if options.once:
            sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
