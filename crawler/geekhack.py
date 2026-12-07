"""Đọc trang danh sách, RSS và topic của geekhack (diễn đàn SMF)."""
import html
import re
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser

from net import FetchError, Refused, fetch

BASE = "https://geekhack.org/index.php"
BOARDS = {70: "GB", 132: "IC"}
PAUSE = 2
MAX_PAGE_BYTES = 5_000_000
# Khách xem thấy giờ miền Trung nước Mỹ. Chỉ cần đúng ngày nên bỏ qua giờ mùa hè.
FORUM_TIME = timezone(timedelta(hours=-6))


def topic_url(topic_id, offset=0):
    return f"{BASE}?topic={topic_id}.{offset}"


class Geekhack:
    """Mỗi lần tải cách nhau ít nhất 2 giây, kể cả khi tải ảnh đính kèm; gặp lỗi tạm thời thì lùi lại lâu dần."""

    BACKOFF = (10, 30, 60)

    def __init__(self, get=fetch, sleep=time.sleep, clock=time.monotonic):
        self._get, self._sleep, self._clock = get, sleep, clock
        self._last = None

    def download(self, url, max_bytes=MAX_PAGE_BYTES):
        for wait in (*self.BACKOFF, None):
            if self._last is not None:
                self._sleep(max(0, PAUSE - (self._clock() - self._last)))
            try:
                return self._timed_get(url, max_bytes)
            except FetchError as error:
                if wait is None or isinstance(error, Refused) or (error.status and error.status < 500 and error.status not in (408, 429)):
                    raise
                asked = int(error.retry_after) if (error.retry_after or "").isdigit() else 0
                self._sleep(min(300, max(wait, asked)))

    def _timed_get(self, url, max_bytes):
        try:
            return self._get(url, max_bytes=max_bytes)[0]
        finally:
            self._last = self._clock()

    def page(self, url):
        # Khách không có cookie thì mã phiên nằm trong mọi link, và mỗi lần tải một khác.
        return re.sub(r"PHPSESSID=\w+(?:&amp;|;|&)?", "", decode(self.download(url)))


def decode(raw):
    """Trang trộn UTF-8 với cp1252: giải mã từng đoạn."""
    parts, i = [], 0
    while i < len(raw):
        try:
            parts.append(raw[i:].decode("utf-8"))
            break
        except UnicodeDecodeError as error:
            bad = i + error.start
            parts.append(raw[i:bad].decode("utf-8"))
            parts.append(raw[bad:bad + 1].decode("cp1252", "replace"))
            i = bad + 1
    return "".join(parts)


@dataclass
class Listed:
    topic_id: int
    board: int
    title: str
    starter: str | None = None
    last_msg: int = 0


def clean_line(text):
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def parse_board(page, board):
    """Các topic thường trên một trang danh sách; bỏ topic ghim vì đó là nội quy và thông báo."""
    found = []
    for row in re.split(r"<tr[ >]", page):
        link = re.search(r'<span id="msg_\d+"><a href="[^"]*topic=(\d+)\.0[^"]*"[^>]*>([^<]+)', row)
        if not link or "stickybg" in row:
            continue
        starter = re.search(r'Started by\s*<a [^>]*title="View the profile of ([^"]+)"', row)
        last = re.search(r'#msg(\d+)"><img [^>]*alt="Last post"', row)
        found.append(Listed(int(link[1]), board, clean_line(link[2]), starter and clean_line(starter[1]), int(last[1]) if last else 0))
    return found


def news_url(board):
    return f"{BASE}?action=.xml;type=rss2;sa=news;board={board};limit=20"


def parse_news(feed, board):
    """RSS topic mới nhất, để không sót topic đã trôi khỏi trang đầu. Đọc bằng regex vì RSS này hay hỏng mã ký tự."""
    found = []
    for item in re.findall(r"<item>(.*?)</item>", feed, re.S):
        link = re.search(r"<link>[^<]*topic=(\d+)\.0</link>", item)
        title = re.search(r"<title>(.*?)</title>", item, re.S)
        if link and title:
            # `]]>&#093;<![CDATA[` là cách SMF viết dấu `]`.
            found.append(Listed(int(link[1]), board, clean_line(re.sub(r"<!\[CDATA\[|\]\]>", "", title[1]))))
    return found


@dataclass
class Post:
    msg_id: int
    author: str
    posted: date
    edited: date | None
    text: str
    """Chữ trong bài. `⟦n⟧` đứng sau chữ của link thứ n trong `links`."""
    links: list[str] = field(default_factory=list)
    images: list[str] = field(default_factory=list)


class _Body(HTMLParser):
    BREAKS = {"br", "div", "li", "tr", "td", "hr", "table", "ul", "ol", "p"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.links, self.images, self.hrefs = [], [], [], []
        # Lời người khác được trích lại không phải lời chủ topic.
        self.quote_depth = 0
        self.header_depth = 0

    @property
    def hidden(self):
        return self.quote_depth or self.header_depth

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "blockquote":
            self.quote_depth += 1
        elif tag == "div" and (self.header_depth or (attrs.get("class") or "").startswith(("quoteheader", "quotefooter"))):
            self.header_depth += 1
        if self.hidden:
            return
        if tag in self.BREAKS:
            self.out.append("\n")
        href = attrs.get("href") or ""
        if tag == "a":
            self.hrefs.append(href if re.match(r"https?://", href) and "highslide" not in (attrs.get("class") or "") else None)
        src = attrs.get("src") or ""
        attached = re.match(r"https://geekhack\.org/index\.php\?action=dlattach;.*;image$", src)
        if tag == "img" and (attached or "bbc_img" in (attrs.get("class") or "") and re.match(r"https?://", src)):
            self.images.append(src)

    def handle_endtag(self, tag):
        if tag == "blockquote":
            self.quote_depth = max(0, self.quote_depth - 1)
            return
        if tag == "div" and self.header_depth:
            self.header_depth -= 1
            return
        if self.hidden:
            return
        if tag == "a" and self.hrefs and (href := self.hrefs.pop()):
            if href not in self.links:
                self.links.append(href)
            self.out.append(f"⟦{self.links.index(href)}⟧")
        if tag in self.BREAKS:
            self.out.append("\n")

    def handle_data(self, data):
        if not self.hidden:
            self.out.append(re.sub(r"[⟦⟧]|\s+", " ", data))

    def text(self):
        lines = (re.sub(r"\s+", " ", line).strip() for line in "".join(self.out).split("\n"))
        return "\n".join(line for line in lines if line)


def parse_day(text, today):
    if "Today" in text:
        return today
    found = re.search(r"(\d{1,2} \w+ \d{4})", text)
    return datetime.strptime(found[1], "%d %B %Y").date() if found else None


@dataclass
class TopicPage:
    title: str
    posts: list[Post]
    """Chỉ bài của chủ topic, theo thứ tự trong trang."""
    offsets: list[int]


def is_gone(page):
    return "appears to be either missing or off limits to you" in page


def parse_topic(page, topic_id, today=None):
    today = today or datetime.now(FORUM_TIME).date()
    posts = []
    title = re.search(r"<title>(.*?)</title>", page, re.S)
    for wrapper in page.split('<div class="post_wrapper">')[1:]:
        if 'class="threadstarter"' not in wrapper:
            continue
        body = re.search(r'<div class="inner" id="msg_(\d+)"[^>]*>(.*?)(?=<div class="moderatorbar">)', wrapper, re.S)
        author = re.search(r'title="View the profile of ([^"]+)"', wrapper)
        on = re.search(r"on:</strong>\s*(.*?)(?:&#187;|»)", wrapper, re.S)
        posted = on and parse_day(on[1], today)
        if not body or not posted:
            continue
        # Phần file đính kèm có số lượt xem, đổi liên tục nên không được lẫn vào chữ trong bài.
        content, _, attached = body[2].partition(f'id="msg_{body[1]}_footer"')
        parser = _Body()
        parser.feed(content.removesuffix("<div ").rstrip())
        parser.close()
        files = [html.unescape(u) for u in re.findall(r'<a href="(https://geekhack\.org/index\.php\?action=dlattach;[^"]+;image)"', attached)]
        edited = re.search(r"Last Edit:(.*?) by ", wrapper, re.S)
        posts.append(Post(int(body[1]), clean_line(author[1]) if author else "", posted, parse_day(edited[1], today) if edited else None,
                          parser.text(), parser.links, list(dict.fromkeys(parser.images + files))))
    offsets = sorted({0, *(int(n) for n in re.findall(rf'class="navPages" href="[^"]*topic={topic_id}\.(\d+)"', page))})
    return TopicPage(clean_line(title[1]) if title else "", posts, offsets)
