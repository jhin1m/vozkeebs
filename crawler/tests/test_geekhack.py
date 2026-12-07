from datetime import date

import pytest

from geekhack import Geekhack, decode, parse_board, parse_news, parse_topic
from net import FetchError, Refused


def test_doc_danh_sach_topic(raw_page):
    sale, interest = parse_board(decode(raw_page("board70.html")), 70), parse_board(decode(raw_page("board132.html")), 132)
    assert (len(sale), len(interest)) == (42, 49)
    ursus = next(t for t in sale if t.topic_id == 127337)
    assert (ursus.title, ursus.starter, ursus.last_msg) == ("[GB] Ursus - EC & MX 65% | GB on November 25. (Group Buy Live)", "Xanira", 3221182)
    # Nội quy được ghim ở đầu trang không phải GB.
    assert 115197 not in {t.topic_id for t in sale}


def test_doc_rss_topic_moi(raw_page):
    news = parse_news(decode(raw_page("news132.xml")), 132)
    assert (news[0].topic_id, news[0].title) == (127383, "[IC] GMK CYL Herald")


def test_trang_tron_hai_bang_ma(raw_page):
    """Trang lưu bằng cp1252, nhưng có trang lại chèn thêm đoạn UTF-8."""
    mixed = raw_page("topic-127337.html") + "Điểm ₫ ô".encode("utf-8") + raw_page("topic-126155.html")
    text = decode(mixed)
    assert "Alu Top+MX PC: €535." in text
    assert "Điểm ₫ ô" in text
    assert "DECEMBER 8 – 22, 2025" in text
    assert "�" not in text


def test_chi_lay_loi_chu_topic(raw_page):
    topic = parse_topic(decode(raw_page("topic-127337.html")), 127337)
    assert {p.author for p in topic.posts} == {"Xanira"}
    assert len(topic.posts) == 5
    assert (topic.posts[0].posted, topic.posts[0].edited) == (date(2026, 11, 18), date(2026, 12, 4))
    everything = "\n".join(p.text for p in topic.posts)
    # Câu này do người khác viết, chủ topic chỉ trích lại.
    assert "december 1" not in everything
    assert "The GB will close on December 25." in topic.posts[-1].text
    assert "https://severe.design/project/ursus" in topic.posts[0].links


def test_hom_nay_la_ngay_cua_dien_dan(raw_page):
    page = decode(raw_page("topic-127321.html")).replace("Thu, 12 November 2026, 03:52:23", "<strong>Today</strong> at 03:52:23")
    assert parse_topic(page, 127321, today=date(2026, 11, 12)).posts[0].posted == date(2026, 11, 12)


def test_ma_phien_trong_link_khong_lam_noi_dung_khac_di(raw_page):
    def visit(session):
        page = raw_page("topic-127337.html").replace(b"index.php?", b"index.php?PHPSESSID=%s&amp;" % session)
        return parse_topic(polite([page])[1].page("x"), 127337)
    assert visit(b"abc123") == visit(b"def456") == parse_topic(decode(raw_page("topic-127337.html")), 127337)


class Clock:
    def __init__(self):
        self.now, self.slept = 0.0, []

    def sleep(self, seconds):
        self.slept.append(seconds)
        self.now += seconds


def polite(replies):
    clock, replies = Clock(), iter(replies)

    def get(url, max_bytes):
        reply = next(replies)
        if isinstance(reply, Exception):
            raise reply
        return reply, {}
    return clock, Geekhack(get, clock.sleep, lambda: clock.now)


def test_nghi_hai_giay_giua_hai_lan_tai():
    clock, forum = polite([b"a", b"b"])
    forum.page("x")
    forum.page("x")
    assert clock.slept == [2]


def test_loi_tam_thoi_thi_lui_lai_lau_dan():
    clock, forum = polite([FetchError("HTTP 503", 503), FetchError("HTTP 429", 429, "120"), b"ok"])
    assert forum.page("x") == "ok"
    assert [s for s in clock.slept if s] == [10, 120]


@pytest.mark.parametrize("error", [FetchError("HTTP 403", 403), Refused("quá nặng")])
def test_loi_chac_chan_thi_khong_tai_lai(error):
    clock, forum = polite([error])
    with pytest.raises(FetchError):
        forum.page("x")
    assert clock.slept == []
