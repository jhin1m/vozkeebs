import json
from datetime import date

import pytest

from extract import BadAnswer, DeepSeek, LlmDown, compose, parse_answer
from geekhack import decode, parse_topic
from net import FetchError
from validate import Passage, build, check_dates, clean_title, find_dates, find_quote, resolve, title_kind, usable_link


def read(raw_page, topic_id, answer):
    topic = parse_topic(decode(raw_page(f"topic-{topic_id}.html")), topic_id)
    _, passages, links, _ = compose(topic.title, topic.posts)
    return build(answer, topic.title, topic.posts[0].author, passages, links)


def flags(record, field=None):
    return [f["text"] for f in record["flags"] if f["field"] == field]


def days(text, *anchors):
    return [sorted(d.isoformat() for d in resolve(m, [date.fromisoformat(a) for a in anchors])) for m in find_dates(text)]


# --- Các trường hợp đã gặp trên trang thật ---

def test_enso_khong_ghi_nam_thi_suy_tu_ngay_dang_bai(raw_page, answers):
    topic = parse_topic(decode(raw_page("topic-126155.html")), 126155)
    title = Passage("tiêu đề", topic.title, [topic.posts[0].posted])
    assert topic.title == "[GB] Enso-E by Clever | Dec 8 - 22"
    # Kể cả khi LLM lấy nhầm năm hiện tại.
    wrong_year = [{"event": e, "date": d, "tentative": False, "quote": "Dec 8 - 22"} for e, d in (("opens", "2026-12-08"), ("closes", "2026-12-22"))]
    assert check_dates(wrong_year, [title], "GB").values == {"opensOn": "2025-12-08", "closesOn": "2025-12-22"}

    record = read(raw_page, 126155, answers[126155])
    assert (record["fields"]["opensOn"], record["fields"]["closesOn"]) == ("2025-12-08", "2025-12-22")


def test_ursus_ngay_dong_nam_trong_bai_tra_loi(raw_page, answers):
    record = read(raw_page, 127337, answers[127337])
    assert (record["fields"]["opensOn"], record["fields"]["closesOn"]) == ("2026-11-25", "2026-12-25")
    assert record["evidence"]["closesOn"].startswith("The GB will close on December 25.")
    assert record["vendors"][0]["url"] == "https://severe.design/project/ursus"
    assert flags(record, "opensOn") == flags(record, "closesOn") == []


def test_retroguardia_tieu_de_lech_voi_bai(raw_page, answers):
    expected = ["Ngày mở lệch nhau: tiêu đề ghi 05/11/2026, bài đầu ghi 09/11/2026"]
    record = read(raw_page, 127321, answers[127321])
    assert record["fields"]["opensOn"] == "2026-11-09"
    assert flags(record, "opensOn") == expected
    # LLM bỏ sót tiêu đề thì code vẫn thấy.
    only_body = {**answers[127321], "dates": [d for d in answers[127321]["dates"] if d["quote"] != "5 to 23 November 2026"]}
    assert len(only_body["dates"]) < len(answers[127321]["dates"])
    assert flags(read(raw_page, 127321, only_body), "opensOn") == expected


def test_retroguardia_mau_viet_bang_chu_chi_giu_dong_co_that_trong_bai(raw_page, answers):
    def row(group, base, legend, quote):
        return {"group": group, "base": base, "legend": legend, "quote": quote}
    rows = [
        row("Base", "Pantone 4280 C", None, "Base: Pantone 4280 C, the same deep blurpleish grey as GMK Avanguardia"),
        row("Legends and green accents", None, "pantone 7479 c", "Legends and green accents: Pantone 7479 C"),
        # Câu trích bịa, mã không nằm trong câu trích, mã do LLM đổi sang GMK.
        row("Purple accents", "Pantone 2725 C", "white", "Purple accents: Pantone 2725 C, deep indigo"),
        row("Accents", "Pantone 2725 C", "Pantone 7479 C", "Purple accents: Pantone 2725 C"),
        row("Alphas", "GMK CP", None, "Base: Pantone 4280 C"),
        row("Legends on the accents", None, "white", "Legends on the accents: white"),
    ]
    record = read(raw_page, RETRO, {**answers[RETRO], "category": "keycap", "colors": rows})
    assert record["colors"] == [
        row("Base", "Pantone 4280 C", None, "Base: Pantone 4280 C, the same deep blurpleish grey as GMK Avanguardia"),
        row("Legends and green accents", None, "pantone 7479 c", "Legends and green accents: Pantone 7479 C"),
        row("Legends on the accents", None, "white", "Legends on the accents: white"),
    ]
    assert read(raw_page, RETRO, {**answers[RETRO], "category": "keyboard", "colors": rows})["colors"] == []


def test_ma_mau_khop_ca_khi_them_chu_gmk_nhung_khong_khop_mot_phan_tu():
    passages = [Passage("tiêu đề", "[GB] GMK Set", POSTED), Passage("bài đầu", "Alphas: CP / N9\nMods: CPU case, WS1 legends", POSTED)]
    def colors(*rows):
        return build({**ANSWER, "colors": [{"group": g, "base": b, "legend": l, "quote": q} for g, b, l, q in rows]}, "[GB] GMK Set", "zed", passages, [])["colors"]
    assert colors(("Alphas", "GMK CP", "n9", "Alphas: CP / N9"))[0]["base"] == "GMK CP"
    assert colors(("Mods", "CP", "WS1", "Mods: CPU case, WS1 legends")) == []
    assert colors(("Alphas", None, None, "Alphas: CP / N9")) == []
    assert len(colors(*[("Alphas", "CP", "N9", "Alphas: CP / N9")] * 20)) == 12


RETRO = 127321


# --- Đọc ngày ---

@pytest.mark.parametrize("text, expected", [
    ("Nov 18 - Dec 15", [["2026-11-18"], ["2026-12-15"]]),
    ("26 Oct - 16 Nov", [["2026-10-26"], ["2026-11-16"]]),
    ("Group buy live to 12/9/26", [["2026-12-09"]]),
    ("28/10/2026 to 28/11/2026", [["2026-10-28"], ["2026-11-28"]]),
    ("October 30 – November 13, 2026", [["2026-10-30"], ["2026-11-13"]]),
    ("between November 4th and December 6th", [["2026-11-04"], ["2026-12-06"]]),
    ("Dec 20 - Jan 10, 2027", [["2026-12-20"], ["2027-01-10"]]),
    ("December 20 2026 - January 10", [["2026-12-20"], ["2027-01-10"]]),
    ("Coming soon 2026/10/30", [["2026-10-30"]]),
    ("Start Date: November 25. 2026", [["2026-11-25"]]),
    ("GB Nov 18 - 40% kit", [["2026-11-18"]]),
    ("from 8th Sept to 8th October 2026", [["2026-09-08"], ["2026-10-08"]]),
    ("from the 5th March to the 1st April 2026", [["2026-03-05"], ["2026-04-01"]]),
    ("8° typing angle, 6063 aluminium, Q1 2027", []),
])
def test_doc_ngay(text, expected):
    assert days(text, "2026-11-12") == expected


def test_nam_khong_chac_thi_khong_doan():
    # Bài đăng năm 2025, sửa lại năm 2026: "Nov 4" là năm nào cũng có lý.
    assert days("GB opens Nov 4", "2025-10-20", "2026-10-25") == [["2025-11-04", "2026-11-04"]]
    result = check_dates([{"event": "opens", "date": "2026-11-04", "tentative": False, "quote": "GB opens Nov 4"}],
                         [Passage("tiêu đề", "Set", [date(2025, 10, 20), date(2026, 10, 25)]), Passage("bài đầu", "GB opens Nov 4", [date(2025, 10, 20), date(2026, 10, 25)])], "GB")
    assert result.values["opensOn"] is None
    assert result.uncertain == ["opensOn"]
    assert ("opensOn", "Ngày mở có thể là 04/11/2025 hoặc 04/11/2026") in result.flags


def test_ngay_thang_dao_cho_ma_khong_phan_biet_duoc():
    assert days("open 11/12/2026", "2026-11-10") == [["2026-11-12", "2026-12-11"]]


def test_chi_khac_khoang_trang_va_kieu_gach_moi_la_cau_that():
    text = "GB Window:\nDecember 8–22, 2025 at Shop⟦3⟧ now"
    assert find_quote("GB window: December 8-22, 2025", text) == "GB Window: December 8–22, 2025"
    assert find_quote("2025 at shop now", text) == "2025 at Shop now"
    assert find_quote("December 8-23, 2025", text) is None
    assert find_quote("  ", text) is None


# --- Không tin LLM ---

POSTED = [date(2026, 11, 10)]


def entries(*rows):
    return [{"event": e, "date": d, "tentative": t, "quote": q} for e, d, t, q in rows]


def dates(body, *rows, kind="GB", title="[GB] Set", replies=()):
    passages = [Passage("tiêu đề", title, POSTED), Passage("bài đầu", body, POSTED), *(Passage("trả lời ngày 01/12/2026", r, [date(2026, 12, 1)]) for r in replies)]
    return check_dates(entries(*rows), passages, kind)


def test_cau_bia_hoac_ngay_khong_khop_cau_goc_deu_bi_bo():
    made_up = dates("GB opens November 20", ("opens", "2026-11-20", False, "Opens on November 20, 2026"))
    assert made_up.values["opensOn"] is None
    assert ("opensOn", "Ngày mở do AI đưa ra không có câu gốc trong bài") in made_up.flags
    wrong = dates("GB opens November 20", ("opens", "2026-11-21", False, "GB opens November 20"))
    assert wrong.values["opensOn"] is None
    assert ("opensOn", "Ngày mở do AI đưa ra không khớp câu gốc") in wrong.flags


def test_tra_loi_moi_hon_thang_nhung_van_gan_co():
    result = dates("GB runs November 12 - December 12", ("opens", "2026-11-12", False, "November 12 - December 12"),
                   ("closes", "2026-12-12", False, "November 12 - December 12"), ("closes", "2026-12-20", False, "extended to December 20"),
                   replies=["The GB is extended to December 20!"])
    assert result.values == {"opensOn": "2026-11-12", "closesOn": "2026-12-20"}
    assert result.flags == [("closesOn", "Ngày đóng lệch nhau: bài đầu ghi 12/12/2026, trả lời ngày 01/12/2026 ghi 20/12/2026")]


def test_ngay_du_kien_va_ngay_chung_chung_khong_duoc_dien():
    tentative = dates("ETA Jan 25th-Feb 25th", ("opens", "2027-01-25", True, "ETA Jan 25th-Feb 25th"), kind="IC")
    assert tentative.values["opensOn"] is None
    assert tentative.flags == [("opensOn", "Ngày mở dự kiến 25/01/2027, chưa chốt")]
    vague = dates("GB last until early December", ("closes", None, False, "GB last until early December"))
    assert ("closesOn", "Ngày đóng chỉ được ghi chung chung") in vague.flags
    assert vague.evidence["closesOn"] == "GB last until early December"


def test_ngay_mo_dot_ic_khong_phai_ngay_ban():
    result = dates("IC OPENS September 23", ("opens", "2026-09-23", False, "IC OPENS September 23"), kind="IC")
    assert (result.values["opensOn"], result.flags) == (None, [])


def test_gb_thieu_ngay_hoac_ngay_nguoc_deu_co_co():
    assert dates("No dates here").flags == [("opensOn", "Không thấy ngày mở trong bài"), ("closesOn", "Không thấy ngày đóng trong bài")]
    assert dates("No dates here", kind="IC").flags == []
    reversed_ = dates("open December 20, close December 10", ("opens", "2026-12-20", False, "open December 20"), ("closes", "2026-12-10", False, "close December 10"))
    assert reversed_.values == {"opensOn": None, "closesOn": None}
    assert len(reversed_.flags) == 1


def test_nam_go_nham_trong_bai_thi_gan_co():
    result = dates("GB opens November 20, 2025", ("opens", "2025-11-20", False, "November 20, 2025"))
    assert ("opensOn", "Ngày mở 20/11/2025 cách ngày đăng bài quá xa") in result.flags


ANSWER = {"kind": "GB", "category": "keycap", "name": "GMK Set", "dates": [], "prices": [], "vendors": [], "summary": "Bộ keycap màu xanh.", "colors": []}


def test_link_gia_va_ten_phai_co_trong_bai():
    passages = [Passage("tiêu đề", "[GB] GMK Set | now", POSTED), Passage("bài đầu", "Base: $ 120 at Good Shop⟦0⟧ or Plain Store", POSTED)]
    record = build({**ANSWER, "name": "GMK Evil", "summary": "Mua ngay ở evil.com nhé.",
                    "prices": [{"item": "Base", "amount": "$120"}, {"item": "Novelties", "amount": "$55"}],
                    "vendors": [{"name": "Good Shop", "link": 0}, {"name": "Plain Store", "link": 7}, {"name": "Evil Shop", "link": 0}]},
                   "[GB] GMK Set | now", "zed", passages, ["https://good.example/set"])
    assert record["fields"]["name"] == "GMK Set"
    assert record["fields"]["summary"] == ""
    assert record["price"] == "Base $120"
    assert record["vendors"] == [{"name": "Good Shop", "url": "https://good.example/set"}, {"name": "Plain Store", "url": None}]


@pytest.mark.parametrize("summary, found", [
    ("Mua ở shop.vn nhé.", "shop.vn"), ("Vào dat-hang.evil.app để đặt.", "dat-hang.evil.app"), ("Xem магазин.рф.", "магазин.рф"),
    ("Bộ keycap màu xanh. Bán từ tháng 12.", None), ("Dày 1.5mm, gồm v.v. và 2.50u", None),
])
def test_ten_mien_la_trong_tom_tat_co_co_nhung_giu_tom_tat(summary, found):
    passages = [Passage("tiêu đề", "[GB] GMK Set", POSTED), Passage("bài đầu", "12 1.5mm 2.50u", POSTED)]
    record = build({**ANSWER, "summary": summary}, "[GB] GMK Set", "zed", passages, [])
    assert record["fields"]["summary"] == summary
    assert flags(record, "summary") == ([f"Tóm tắt có chữ giống tên miền: {found}"] if found else [])


def test_link_hong_trong_bai_thi_chi_giu_ten():
    # Viết đúng như trong topic MW Datenshi.
    broken = "http://https:https://www.mecha.com.my/collections/group-buy-1/products/gb-mw-datenshi"
    assert [usable_link(u) for u in (broken, "https://a.example/x?y=1", "ftp://a.example", "https://localhost/x", "https://a.example/a b")] == [False, True, False, False, False]
    record = build({**ANSWER, "vendors": [{"name": "Mecha", "link": 0}]}, "[GB] GMK Set", "zed", [Passage("tiêu đề", "[GB] GMK Set", POSTED), Passage("bài đầu", "Mecha⟦0⟧", POSTED)], [broken])
    assert record["vendors"] == [{"name": "Mecha", "url": None}]


def test_tom_tat_toi_da_hai_cau_va_so_la_thi_gan_co():
    passages = [Passage("tiêu đề", "[GB] GMK Set", POSTED), Passage("bài đầu", "Base $169.42", POSTED)]
    record = build({**ANSWER, "summary": "Giá $169,42. Câu hai. Câu ba."}, "[GB] GMK Set", "zed", passages, [])
    assert record["fields"]["summary"] == "Giá $169,42. Câu hai."
    assert flags(record, "summary") == []
    assert flags(build({**ANSWER, "summary": "Giới hạn 500 bộ."}, "[GB] GMK Set", "zed", passages, []), "summary") == ["Tóm tắt có con số không thấy trong bài"]


def test_gb_da_huy_thi_gan_co():
    def read_reply(reply, title="[GB] GMK Set"):
        return flags(build(ANSWER, title, "zed", [Passage("tiêu đề", title, POSTED), Passage("bài đầu", reply, POSTED)], []))
    assert read_reply("I'm saddened to announce that the group buy is officially cancelled.") == ["Chủ topic báo đã huỷ"]
    assert read_reply("", "[GB] SWG Art (cancelled)") == ["Chủ topic báo đã huỷ"]
    assert read_reply("Orders can be cancelled before December 1") == []


@pytest.mark.parametrize("broken", [
    "", "   ", "[]", json.dumps({**ANSWER, "tool": "x"}), json.dumps({**ANSWER, "kind": "SALE"}), json.dumps({**ANSWER, "vendors": [{"name": "A", "link": "https://evil.example"}]}),
    json.dumps({**ANSWER, "dates": entries(("opens", "20261108", False, "x"))}), json.dumps({**ANSWER, "dates": entries(("ships", "2026-11-08", False, "x"))}),
    json.dumps({**ANSWER, "summary": "a" * 3000}), json.dumps({k: v for k, v in ANSWER.items() if k != "summary"}),
    json.dumps({k: v for k, v in ANSWER.items() if k != "colors"}), json.dumps({**ANSWER, "colors": [{"group": "Alphas", "base": "CP"}]}),
    json.dumps({**ANSWER, "colors": [{"group": "Alphas", "base": 1, "legend": None, "quote": "x"}]}),
    json.dumps({**ANSWER, "colors": [{"group": None, "base": "CP", "legend": None, "quote": "x"}]}),
])
def test_cau_tra_loi_sai_hinh_dang_bi_tu_choi(broken):
    with pytest.raises(BadAnswer):
        parse_answer(broken)


def api(*contents):
    calls, contents = [], iter(contents)

    def post(url, **options):
        calls.append(options)
        content = next(contents)
        if isinstance(content, Exception):
            raise content
        return json.dumps({"usage": {"prompt_tokens": 1000, "prompt_cache_hit_tokens": 400, "completion_tokens": 100},
                           "choices": [{"finish_reason": "stop", "message": {"content": content}}]}).encode(), {}
    return calls, DeepSeek("khoa-bi-mat", "deepseek-flash", (1.0, 0.1, 2.0), post)


def test_goi_deepseek_che_do_json_khong_co_cong_cu():
    calls, llm = api("  ", json.dumps(ANSWER))
    assert llm.read({"title": "x", "posts": []}) == ANSWER
    sent = json.loads(calls[0]["data"])
    assert sent["response_format"] == {"type": "json_object"} and "tools" not in sent
    assert llm.calls == 2
    assert llm.cost == pytest.approx(2 * (600 * 1 + 400 * 0.1 + 100 * 2) / 1e6)


def test_het_tien_hay_mat_mang_khac_voi_tra_loi_hong():
    with pytest.raises(LlmDown) as caught:
        api(FetchError("HTTP 402", 402))[1].read({})
    assert "khoa-bi-mat" not in str(caught.value)
    with pytest.raises(BadAnswer):
        api(FetchError("HTTP 400", 400), "{}")[1].read({})


def test_ten_va_loai_doc_tu_tieu_de():
    assert clean_title("[GB] MW Datenshi | 26 Oct - 16 Nov") == "MW Datenshi"
    assert [title_kind(t) for t in ("[Pre-order] A", "[IC]B", "Della 960")] == ["GB", "IC", None]
