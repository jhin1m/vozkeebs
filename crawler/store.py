"""Trạng thái bền của crawler và việc ghi outbox. Bị ngắt ở bất kỳ đâu thì lần chạy sau làm tiếp, không mất và không nhân đôi."""
import json
import os
import re
import shutil
import sqlite3
import time
from datetime import date
from pathlib import Path

from geekhack import Post

ENTRY = re.compile(r"\d{1,9}-\d{4,6}-[0-9a-f]{12}")
KEEP_DAYS = 90

SCHEMA = """
create table if not exists topics (
  topic_id integer primary key,
  board integer not null,
  title text not null,
  starter text,
  last_msg integer not null default 0,
  due integer not null default 1,         -- còn phải đọc
  tries integer not null default 0,       -- số lần bắt đầu đọc mà chưa xong
  bad_answers integer not null default 0, -- số lần chạy LLM trả lời hỏng cho cùng nội dung
  checked_at integer not null default 0,
  partial integer not null default 0,     -- có trang giữa chưa từng đọc
  read_hash text,                         -- nội dung đã được LLM đọc xong
  sent_key text,                          -- kết quả đã ghi ra outbox gần nhất
  rev integer not null default 0,
  kind text,
  closes_on text
);
create table if not exists posts (
  topic_id integer not null,
  msg_id integer not null,
  author text not null,
  posted text not null,
  edited text,
  text text not null,
  links text not null,
  images text not null,
  primary key (topic_id, msg_id)
);
"""


class Store:
    def __init__(self, root):
        self.root = Path(root)
        self.outbox = self.root / "outbox"
        self.outbox.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.root / "state.sqlite")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("pragma journal_mode = wal; pragma synchronous = full;" + SCHEMA)

    def close(self):
        self.db.close()

    def see(self, listed):
        """Ghi nhận topic thấy trên trang danh sách. Topic mới, có trả lời mới hoặc đổi tiêu đề thì phải đọc."""
        with self.db:
            for t in listed:
                self.db.execute(
                    """insert into topics (topic_id, board, title, starter, last_msg) values (?, ?, ?, ?, ?)
                       on conflict (topic_id) do update set
                         due = case when excluded.last_msg > last_msg or excluded.title <> title then 1 else due end,
                         last_msg = max(last_msg, excluded.last_msg), title = excluded.title,
                         board = excluded.board, starter = coalesce(excluded.starter, starter)""",
                    (t.topic_id, t.board, t.title, t.starter, t.last_msg))

    def known(self, topic_id):
        return self.db.execute("select 1 from topics where topic_id = ?", (topic_id,)).fetchone() is not None

    def wake_open_sales(self, today, now):
        """Chủ topic hay sửa ngày ngay trong bài đầu mà không trả lời, nên GB chưa đóng được đọc lại mỗi ngày."""
        with self.db:
            self.db.execute("update topics set due = 1 where kind = 'GB' and closes_on >= ? and checked_at < ?", (today.isoformat(), now - 24 * 3600))

    def due(self):
        return self.db.execute("select * from topics where due = 1 order by topic_id desc").fetchall()

    def update(self, topic_id, **values):
        with self.db:
            self.db.execute(f"update topics set {', '.join(f'{k} = ?' for k in values)} where topic_id = ?", (*values.values(), topic_id))

    def save_posts(self, topic_id, posts):
        with self.db:
            self.db.executemany(
                "insert or replace into posts values (?, ?, ?, ?, ?, ?, ?, ?)",
                [(topic_id, p.msg_id, p.author, p.posted.isoformat(), p.edited and p.edited.isoformat(), p.text, json.dumps(p.links), json.dumps(p.images)) for p in posts])

    def posts(self, topic_id):
        rows = self.db.execute("select * from posts where topic_id = ? order by msg_id", (topic_id,)).fetchall()
        return [Post(r["msg_id"], r["author"], date.fromisoformat(r["posted"]), r["edited"] and date.fromisoformat(r["edited"]),
                     r["text"], json.loads(r["links"]), json.loads(r["images"])) for r in rows]

    # --- outbox ---

    def read_entry(self, name):
        """Kết quả trong một mục đã ghi xong nhưng chưa kịp lưu trạng thái."""
        try:
            return json.loads((self.outbox / name / "item.json").read_bytes())
        except (OSError, ValueError):
            return None

    def write_entry(self, name, item, photos):
        """Ghi vào tên tạm rồi đổi tên, nên bên đọc chỉ thấy mục đã đủ."""
        target, partial = self.outbox / name, self.outbox / f".tmp-{name}"
        shutil.rmtree(partial, ignore_errors=True)
        partial.mkdir()
        for file, data in photos:
            _write(partial / file, data)
        _write(partial / "item.json", json.dumps(item, ensure_ascii=False, indent=1).encode())
        _sync_dir(partial)
        if target.exists():
            shutil.rmtree(partial)
        else:
            partial.rename(target)
            _sync_dir(self.outbox)

    def tidy(self, now=None):
        oldest = (now or time.time()) - KEEP_DAYS * 86400
        for path in self.outbox.iterdir():
            if path.name.startswith(".tmp-") or (ENTRY.fullmatch(path.name) and path.lstat().st_mtime < oldest):
                shutil.rmtree(path, ignore_errors=True)

    def read_status(self):
        try:
            status = json.loads((self.outbox / "status.json").read_bytes())
            return status if isinstance(status, dict) else {}
        except (OSError, ValueError):
            return {}

    def write_status(self, status):
        partial = self.outbox / ".status.tmp"
        _write(partial, json.dumps(status, ensure_ascii=False, indent=1).encode())
        partial.replace(self.outbox / "status.json")


def _write(path, data):
    with open(path, "wb") as file:
        file.write(data)
        file.flush()
        os.fsync(file.fileno())


def _sync_dir(path):
    handle = os.open(path, os.O_RDONLY)
    try:
        os.fsync(handle)
    finally:
        os.close(handle)
