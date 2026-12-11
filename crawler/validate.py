"""Đối chiếu điều LLM trả về với bài gốc. LLM chỉ được chỉ chỗ; ngày, link và giá do code đọc lại từ bài."""
import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from urllib.parse import urlsplit

KINDS = ("IC", "GB")
CATEGORIES = ("keycap", "keyboard", "accessory")
FIELD_OF = {"opens": "opensOn", "closes": "closesOn"}
LABEL = {"opens": "Ngày mở", "closes": "Ngày đóng"}

# --- Tìm câu gốc -----------------------------------------------------------------------------------------------------

_SAME = str.maketrans({"–": "-", "—": "-", "−": "-", "‒": "-", "‑": "-", "’": "'", "‘": "'", "“": '"', "”": '"'})
_MARK = re.compile(r"(?:⟦\d+⟧)+")


def _normal(text):
    """Chuỗi để so sánh, kèm vị trí của từng ký tự trong chuỗi gốc."""
    chars, at, i = [], [], 0
    while i < len(text):
        if mark := _MARK.match(text, i):
            i = mark.end()
            continue
        char = text[i].translate(_SAME).lower()
        if char.isspace():
            char = " "
        if not (char == " " and (not chars or chars[-1] == " ")):
            for c in char:
                chars.append(c)
                at.append(i)
        i += 1
    return "".join(chars), at


def find_quote(quote, text):
    """Đoạn thật trong `text` khớp với `quote`, hoặc `None`. Chỉ bỏ qua khác biệt về khoảng trắng, kiểu gạch, kiểu nháy."""
    needle = _normal(quote)[0].strip()
    if len(needle) < 4:
        return None
    hay, at = _normal(text)
    start = hay.find(needle)
    if start < 0:
        return None
    return re.sub(r"\s+", " ", _MARK.sub("", text[at[start]:at[start + len(needle) - 1] + 1])).strip()


# --- Đọc ngày --------------------------------------------------------------------------------------------------------

_NAMES = ("january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december")
_MONTH = r"(?P<{0}>" + "|".join(f"{n}|{n[:3]}" for n in _NAMES) + r"|sept)\b\.?"
_DAY = r"(?P<{0}>\d{{1,2}})(?:st|nd|rd|th)?(?![\d:])"
_YEAR = r"(?:[\s,.]*(?P<y>20\d\d)\b)?"
_TO = r"\s*(?:-|~|>|to|thru|through|until|till)\s*(?:the\s+)?"
# "between November 4th and December 6th"; chỉ dùng giữa hai ngày đủ cả tháng, vì "Nov 18 and 25 units" không phải khoảng.
_JOIN = _TO.replace("|till)", "|till|and)")
_PATTERNS = [re.compile(p) for p in (
    r"\b(?P<y>20\d\d)[-/.](?P<m>\d{1,2})[-/.](?P<d>\d{1,2})\b",
    r"\b(?P<n1>\d{1,2})[-/.](?P<n2>\d{1,2})[-/.](?P<y>20\d\d|\d\d)\b",
    # "Dec 8 - 22, 2025"; số sau gạch không được là ngày của tháng đứng sau nó.
    r"\b" + _MONTH.format("m") + r"\s*" + _DAY.format("d") + _TO + _DAY.format("d2") + r"(?!\s*(?:of\s+)?" + _MONTH.format("x") + ")" + _YEAR,
    # "5 to 23 November 2026"
    r"\b" + _DAY.format("d") + _TO + _DAY.format("d2") + r"\s*(?:of\s+)?" + _MONTH.format("m") + _YEAR,
    r"\b" + _MONTH.format("m") + r"\s*" + _DAY.format("d") + _YEAR,
    r"\b" + _DAY.format("d") + r"[\s-]*(?:of\s+)?" + _MONTH.format("m") + _YEAR,
    r"(?<![\d/.$€£-])(?P<n1>\d{1,2})/(?P<n2>\d{1,2})(?![\d/%])",
)]


@dataclass
class Mention:
    """Một ngày viết trong bài. `options` có hai phần tử khi dạng số đọc được cả kiểu Mỹ lẫn kiểu châu Âu."""
    start: int
    end: int
    year: int | None
    options: list[tuple[int, int]]
    range_start: bool = False
    range_end: bool = False


def _month(name):
    return next(i for i, full in enumerate(_NAMES, 1) if full.startswith(name[:3]))


def _is_day(month, day):
    return 1 <= month <= 12 and 1 <= day <= (29 if month == 2 else 30 if month in (4, 6, 9, 11) else 31)


def find_dates(text):
    text = re.sub(r"\s", " ", text.translate(_SAME).lower())
    found = []
    for pattern in _PATTERNS:
        for match in pattern.finditer(text):
            if any(match.start() < m.end and m.start < match.end() for m in found):
                continue
            part = match.groupdict()
            year = int(part["y"]) if part.get("y") else None
            if year is not None and year < 100:
                year += 2000
            if "n1" in part:
                a, b = int(part["n1"]), int(part["n2"])
                options = [o for o in dict.fromkeys([(a, b), (b, a)]) if _is_day(*o)]
            else:
                month = int(part["m"]) if part["m"].isdigit() else _month(part["m"])
                options = [(month, int(part["d"]))]
            days = [options]
            if part.get("d2"):
                days.append([(options[0][0], int(part["d2"]))])
            if not all(d and all(_is_day(*o) for o in d) for d in days):
                continue
            mentions = [Mention(match.start(), match.end(), year, d) for d in days]
            if len(mentions) == 2:
                mentions[0].range_start = mentions[1].range_end = True
            found += mentions
    found.sort(key=lambda m: (m.start, m.range_end))
    for a, b in zip(found, found[1:]):
        if a.start == b.start or not re.fullmatch(_JOIN, text[a.end:b.start]):
            continue
        a.range_start = b.range_end = True
        # "Nov 4 - Dec 6, 2026": năm chỉ viết một lần cho cả khoảng.
        if a.year is None and b.year is not None:
            a.year = b.year - (a.options[0][0] > b.options[0][0])
        elif b.year is None and a.year is not None:
            b.year = a.year + (b.options[0][0] < a.options[0][0])
    return found


# Bài thường viết trước khi mở vài tháng, hoặc báo lại ngày vừa qua. Xa hơn thì không đoán năm.
BEFORE, AFTER = timedelta(days=45), timedelta(days=270)


def resolve(mention, anchors):
    """Các ngày mà `mention` có thể là, tính từ ngày đăng và ngày sửa bài chứ không từ ngày hiện tại."""
    def near(day):
        return any(a - BEFORE <= day <= a + AFTER for a in anchors)

    def days(years):
        out = set()
        for year in years:
            for month, day in mention.options:
                try:
                    out.add(date(year, month, day))
                except ValueError:
                    pass
        return out

    if mention.year is not None:
        exact = days([mention.year])
        return exact if len(exact) == 1 else {d for d in exact if near(d)} or exact
    return {d for d in days({a.year + n for a in anchors for n in (-1, 0, 1)}) if near(d)}


# --- Ghép lại --------------------------------------------------------------------------------------------------------

@dataclass
class Passage:
    """Một chỗ có thể chứa ngày: tiêu đề, bài đầu, hoặc một bài trả lời của chủ topic. Xếp từ cũ tới mới."""
    label: str
    text: str
    anchors: list[date]


@dataclass
class Claim:
    day: date
    quote: str
    order: int
    label: str


@dataclass
class Dates:
    values: dict = field(default_factory=dict)
    evidence: dict = field(default_factory=dict)
    flags: list = field(default_factory=list)
    uncertain: list = field(default_factory=list)


def vn(day):
    return day.strftime("%d/%m/%Y")


def _locate(quote, passages):
    """Chỗ chứa câu gốc. Cùng một câu có ở nhiều nơi thì lấy nơi cũ nhất, vì năm suy từ lần viết đầu tiên."""
    for order, passage in enumerate(passages):
        if real := find_quote(quote, passage.text):
            return order, passage, real
    return None


# "IC OPENS September 23": ngày bắt đầu hỏi ý kiến, không phải ngày bán. LLM vẫn lấy nhầm dù đã được dặn.
_IC_PERIOD = re.compile(r"\b(?:ic|interest check)\s+(?:opens?|opened|starts?|started|closes?|closed|ends?|ended|period|dates?)\b", re.I)


def check_dates(entries, passages, kind):
    result = Dates()
    claims = {"opens": [], "closes": []}
    doubts = {"opens": [], "closes": []}
    notes = {"opens": [], "closes": []}

    def doubt(event, text, quote=None, told=None):
        doubts[event].append((text, told))
        if quote:
            notes[event].append(quote)

    for entry in entries:
        event, quote = entry["event"], entry["quote"]
        told = entry["date"] and date.fromisoformat(entry["date"])
        place = _locate(quote, passages)
        if not place:
            doubt(event, f"{LABEL[event]} do AI đưa ra không có câu gốc trong bài", told=told)
            continue
        order, passage, real = place
        if _IC_PERIOD.search(real):
            continue
        if told is None:
            doubt(event, f"{LABEL[event]} chỉ được ghi chung chung", real)
            continue
        days = set().union(*(resolve(m, passage.anchors) for m in find_dates(real) if (told.month, told.day) in m.options))
        if not days:
            doubt(event, f"{LABEL[event]} do AI đưa ra không khớp câu gốc", real, told)
        elif len(days) > 1:
            doubt(event, f"{LABEL[event]} có thể là {' hoặc '.join(vn(d) for d in sorted(days))}", real)
        elif entry["tentative"]:
            doubt(event, f"{LABEL[event]} dự kiến {vn(next(iter(days)))}, chưa chốt", real)
        else:
            claims[event].append(Claim(days.pop(), real, order, passage.label))

    _add_title_dates(claims, doubts, passages[0])

    for event in claims:
        name, label, said = FIELD_OF[event], LABEL[event], claims[event]
        result.values[name] = None
        if said:
            # Chủ topic trả lời sau thường là để báo đổi ngày; trong cùng bài đầu thì nội dung đáng tin hơn tiêu đề.
            best = max(said, key=lambda c: c.order)
            result.values[name], result.evidence[name] = best.day.isoformat(), best.quote
            if len({c.day for c in said}) > 1:
                first = {}
                for claim in sorted(said, key=lambda c: c.order):
                    first.setdefault(claim.day, claim.label)
                result.flags.append((name, f"{label} lệch nhau: " + ", ".join(f"{where} ghi {vn(day)}" for day, where in first.items())))
            first_day = min(a for p in passages for a in p.anchors)
            last_day = max(a for p in passages for a in p.anchors)
            if not first_day - timedelta(days=90) <= best.day <= last_day + timedelta(days=400):
                result.flags.append((name, f"{label} {vn(best.day)} cách ngày đăng bài quá xa"))
        elif notes[event]:
            result.evidence[name] = notes[event][0]
        # Câu trích hỏng không đáng lo khi chính ngày đó đã có câu khác chứng minh. IC thì chưa có ngày cụ thể là chuyện thường.
        proven = {c.day for c in said}
        useful = [text for text, told in dict.fromkeys(doubts[event]) if told not in proven and (kind == "GB" or "chung chung" not in text)]
        result.flags += [(name, d) for d in useful]
        if useful:
            result.uncertain.append(name)
        if kind == "GB" and not said and not useful:
            result.flags.append((name, f"Không thấy {label.lower()} trong bài"))

    opens, closes = result.values["opensOn"], result.values["closesOn"]
    if opens and closes:
        length = (date.fromisoformat(closes) - date.fromisoformat(opens)).days
        if length < 0:
            # Form duyệt không nhận khoảng ngược, và không biết ngày nào mới đúng.
            result.flags.append(("closesOn", f"Ngày mở {vn(date.fromisoformat(opens))} lại sau ngày đóng {vn(date.fromisoformat(closes))}"))
            result.values.update(opensOn=None, closesOn=None)
            result.uncertain = ["opensOn", "closesOn"]
        elif length > 120:
            result.flags.append(("closesOn", f"Mở tới {length} ngày, dài bất thường"))
    return result


def _add_title_dates(claims, doubts, title):
    """Đọc ngày ở tiêu đề mà không qua LLM, vì LLM hay bỏ sót chỗ tiêu đề và bài lệch nhau."""
    known = {c.day for said in claims.values() for c in said}
    for mention in find_dates(title.text):
        days = resolve(mention, title.anchors)
        if len(days) != 1 or days & known:
            continue
        day = days.pop()
        event = "opens" if mention.range_start else "closes" if mention.range_end else None
        if event:
            claims[event].append(Claim(day, title.text, 0, title.label))
        else:
            near = "closes" if re.search(r"\b(?:to|until|till|ends?|thru|through|clos\w+)\W*$", title.text[:mention.start].lower()) else "opens"
            doubts[near].append((f"Tiêu đề có ngày {vn(day)}, không khớp ngày mở hay ngày đóng trong bài", None))


# --- Các trường còn lại ----------------------------------------------------------------------------------------------

_URL = re.compile(r"https?:|www\.|\b[\w-]+\.(?:com|net|org|io|gg|co|xyz|design|shop|store|club|me|ly)\b", re.I)
# Có hơn nghìn đuôi tên miền, mà tên người cũng viết kiểu này ("zetina.kb"), nên chỉ nhắc admin chứ không bỏ tóm tắt.
_DOMAIN = re.compile(r"\b[\w-]+(?:\.[\w-]+)*\.[^\W\d_]{2,}\b")


def _digits(text):
    """Các số trong bài, bỏ dấu chấm và phẩy để $169,42 khớp $169.42."""
    return {re.sub(r"[.,]", "", n).lstrip("0") or "0" for n in re.findall(r"\d+(?:[.,]\d+)*", text)}


def usable_link(url):
    """Người viết bài hay dán link hỏng kiểu `http://https:https://...`; app không nhận những link đó."""
    try:
        parts = urlsplit(url)
        return (parts.scheme in ("http", "https") and bool(re.fullmatch(r"[\w-]+(?:\.[\w-]+)+", parts.hostname or "")) and parts.port != 0
                and len(url) <= 500 and not re.search(r"\s", url))
    except ValueError:
        return False


def clean_title(title):
    """Tên đọc từ tiêu đề khi không có LLM: bỏ nhãn [GB] và phần sau dấu gạch đứng."""
    name = re.sub(r"^\s*(?:\[[^\]]*\]\s*)+", "", title).split("|")[0].strip(" -–—")
    return (name or title)[:120].strip() or "Chưa rõ tên"


def title_kind(title):
    tag = re.match(r"\s*\[([^\]]+)\]", title)
    if not tag:
        return None
    word = re.sub(r"[^a-z]", "", tag[1].lower())
    return "IC" if word in ("ic", "interestcheck") else "GB" if word in ("gb", "groupbuy", "preorder") else None


MAX_COLORS = 12


def _has_code(code, quote):
    """Mã có đúng trong câu trích, không tính hoa thường và chữ GMK đứng trước. "CP" không khớp "CPU"."""
    needle = re.sub(r"^gmk\s*", "", _normal(code)[0].strip())
    return bool(needle) and re.search(rf"(?<![a-z0-9]){re.escape(needle)}(?![a-z0-9])", _normal(quote)[0]) is not None


def check_colors(rows, passages):
    """Dòng màu có câu gốc thật trong bài và mọi mã đều nằm trong câu đó. Mã do LLM suy ra hay đổi từ hệ khác thì bỏ."""
    kept = []
    for row in rows:
        group = re.sub(r"\s+", " ", row["group"]).strip()[:80]
        codes = {part: re.sub(r"\s+", " ", row[part]).strip() if row[part] else None for part in ("base", "legend")}
        place = _locate(row["quote"], passages)
        if not group or not place or not any(codes.values()) or any(c is not None and (not c or len(c) > 80) for c in codes.values()):
            continue
        real = place[2]
        if all(c is None or _has_code(c, real) for c in codes.values()):
            kept.append({"group": group, **codes, "quote": real[:400]})
        if len(kept) == MAX_COLORS:
            break
    return kept


_CANCELLED = re.compile(r"\b(?:gb|group\s?-?buy|pre-?order|project|set)\b[^.\n]{0,40}\bcancell?ed\b", re.I)


def build(raw, title, author, passages, links):
    """Ghép bản ghi cuối cùng từ câu trả lời đã đúng hình dạng của LLM và bài gốc."""
    source = "\n".join(_MARK.sub(" ", p.text) for p in passages)
    flat = _normal(source)[0]
    squeezed = re.sub(r"\s", "", flat)
    flags = []

    tagged = title_kind(title)
    kind = tagged or raw["kind"]
    if tagged and raw["kind"] and raw["kind"] != tagged:
        flags.append((None, f"Tiêu đề ghi {tagged} nhưng nội dung giống {raw['kind']}"))
    if not kind:
        flags.append((None, "Có thể không phải IC hay GB"))

    # Màn hình duyệt chỉ hiện tên và ngày, nên GB đã huỷ trông vẫn như đang mở.
    if re.search(r"cancell?ed", title, re.I) or any(_CANCELLED.search(p.text) for p in passages):
        flags.append((None, "Chủ topic báo đã huỷ"))

    words = re.findall(r"\w+", raw["name"].lower())
    known = set(re.findall(r"\w+", flat))
    name = raw["name"][:120].strip() if words and all(w in known for w in words) else clean_title(title)

    summary = " ".join(re.split(r"(?<=[.!?])\s+(?=\S)", re.sub(r"\s+", " ", raw["summary"]).strip())[:2])[:600]
    if _URL.search(summary):
        summary = ""
        flags.append(("summary", "Bỏ tóm tắt vì có link"))
    else:
        if domain := _DOMAIN.search(summary):
            flags.append(("summary", f"Tóm tắt có chữ giống tên miền: {domain[0][:80]}"))
        if _digits(summary) - _digits(source):
            flags.append(("summary", "Tóm tắt có con số không thấy trong bài"))

    prices = []
    for price in raw["prices"]:
        amount, item = price["amount"].strip(), re.sub(r"\s+", " ", price["item"]).strip()
        if re.search(r"\d", amount) and re.sub(r"\s", "", _normal(amount)[0]) in squeezed and not _URL.search(item):
            prices.append(f"{item} {amount}".strip()[:120])
    price_text = ""
    for price in dict.fromkeys(prices):
        if len(price_text) + len(price) < 480:
            price_text += ("; " if price_text else "") + price

    vendors, seen = [], set()
    for vendor in raw["vendors"]:
        label = re.sub(r"\s+", " ", vendor["name"]).strip()[:120]
        link = vendor["link"]
        url = links[link] if link is not None and 0 <= link < len(links) and usable_link(links[link]) else None
        if not label or _normal(label)[0] not in flat or label.lower() in seen or len(vendors) == 30:
            continue
        seen.add(label.lower())
        vendors.append({"name": label, "url": url})

    dates = check_dates(raw["dates"], passages, kind)
    colors = check_colors(raw["colors"], passages) if raw["category"] == "keycap" else []
    return {
        "fields": {"kind": kind, "category": raw["category"], "name": name, "author": (author or "").strip()[:80] or None,
                   "opensOn": dates.values["opensOn"], "closesOn": dates.values["closesOn"], "summary": summary},
        "uncertain": dates.uncertain,
        "evidence": {name: quote[:1000] for name, quote in dates.evidence.items()},
        "price": price_text or None,
        "vendors": vendors,
        "flags": [{"field": name, "text": text} for name, text in flags + dates.flags],
        "incomplete": False,
        "colors": colors,
    }


def build_without_llm(title, author):
    return {
        "fields": {"kind": title_kind(title), "category": None, "name": clean_title(title), "author": (author or "").strip()[:80] or None,
                   "opensOn": None, "closesOn": None, "summary": ""},
        "uncertain": [], "evidence": {}, "price": None, "vendors": [],
        "flags": [{"field": None, "text": "Chưa đọc được nội dung bài bằng AI, cần tự điền"}],
        "incomplete": True,
        "colors": [],
    }
