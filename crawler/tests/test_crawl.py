import json

import pytest

from crawl import Crawler, result_key, run_once
from extract import BadAnswer, LlmDown
from geekhack import Geekhack, decode, parse_board
from net import FetchError
from store import Store

URSUS, RETRO, ENSO = 127337, 127321, 126155
NOW = 1796700000  # 08/12/2026


class Forum:
    """Phục vụ các trang thật đã lưu. Trang danh sách chỉ giữ ba topic có trang riêng trong bộ mẫu."""

    def __init__(self, raw_page):
        board = raw_page("board70.html")
        head, *rows = board.split(b"<tr>")
        kept = [r for r in rows if any(b'topic=%d.0"' % t in r for t in (URSUS, RETRO, ENSO))]
        self.pages = {"board=70.0": b"<tr>".join([head, *kept]), "board=132.0": raw_page("board132.html").split(b"<tr>")[0]}
        # Board IC cần ít nhất một topic, nếu không lần chạy bị coi là thất bại.
        self.pages["board=132.0"] += b"<tr>" + kept[0].replace(b"stickybg", b"")
        for topic in (URSUS, RETRO, ENSO):
            self.pages[f"topic={topic}.0"] = raw_page(f"topic-{topic}.html")
        self.down = False

    def get(self, url, max_bytes):
        if self.down:
            raise FetchError("HTTP 503", 503)
        return next((body for key, body in self.pages.items() if url.endswith(key)), b""), {}

    def edit(self, key, old, new):
        assert old in self.pages[key]
        self.pages[key] = self.pages[key].replace(old, new)


class Llm:
    def __init__(self, answers):
        self.answers, self.calls, self.cost, self.error = answers, 0, 0.0, None

    def read(self, document):
        self.calls += 1
        if self.error:
            raise self.error
        return next(a for t, a in self.answers.items() if a["name"].split()[0] in document["title"] or a["name"] in document["title"])


@pytest.fixture
def world(tmp_path, raw_page, answers):
    class World:
        forum, store, options, clock = Forum(raw_page), Store(tmp_path), {}, NOW

        def run(self, **llm):
            self.llm = Llm(answers)
            self.llm.error = llm.get("error")
            forum = Geekhack(self.forum.get, lambda s: None, lambda: 0)
            return run_once(self.store, lambda: Crawler(self.store, forum, self.llm, photos=lambda urls, _: [b"anh"] * min(5, len(urls)), clock=lambda: self.clock, **self.options),
                            lambda: self.clock)

        def entries(self):
            return sorted(p.name for p in self.store.outbox.iterdir() if p.is_dir())

        def item(self, topic, rev):
            return next(json.loads((self.store.outbox / n / "item.json").read_bytes()) for n in self.entries() if n.startswith(f"{topic}-{rev:04d}-"))

        @property
        def status(self):
            return json.loads((self.store.outbox / "status.json").read_bytes())
    return World()


def test_chay_hai_lan_lien_thi_lan_hai_khong_co_muc_moi(world):
    assert world.run()
    first = world.entries()
    assert [n.split("-")[0] for n in first] == [str(ENSO), str(RETRO), str(URSUS)]
    item = world.item(URSUS, 1)
    assert item["fields"]["closesOn"] == "2026-12-25"
    assert item["photos"] == ["1.webp", "2.webp", "3.webp", "4.webp", "5.webp"]
    assert world.run()
    assert world.entries() == first
    assert world.llm.calls == 0
    assert world.status["written"] == 0


def test_co_tra_loi_moi_nhung_khong_phai_chu_topic_thi_khong_goi_llm(world):
    world.run()
    world.forum.edit("board=70.0", b"#msg3221182", b"#msg3299999")
    world.run()
    assert world.llm.calls == 0 and len(world.entries()) == 3


def test_doi_ngay_trong_bai_thi_co_them_mot_muc(world, answers):
    world.run()
    world.forum.edit("board=70.0", b"#msg3221182", b"#msg3299999")
    world.forum.edit(f"topic={URSUS}.0", b"close on December 25.", b"close on December 30.")
    for entry in answers[URSUS]["dates"]:
        entry["quote"] = entry["quote"].replace("December 25.", "December 30.")
        entry["date"] = entry["date"].replace("2026-12-25", "2026-12-30")
    world.run()
    assert len(world.entries()) == 4
    assert world.item(URSUS, 2)["fields"]["closesOn"] == "2026-12-30"


def test_muc_gui_di_co_mau_keycap(world, answers):
    answers[RETRO]["colors"] = [{"group": "Base", "base": "Pantone 4280 C", "legend": None, "quote": "Base: Pantone 4280 C"}]
    world.run()
    assert world.item(RETRO, 1)["colors"] == [{"group": "Base", "base": "Pantone 4280 C", "legend": None, "quote": "Base: Pantone 4280 C"}]
    assert "colors" not in world.item(URSUS, 1)


def test_khoa_ket_qua_chi_tinh_mau_khi_co_mau():
    record = {"fields": {"kind": "GB", "opensOn": None, "closesOn": None}, "flags": [], "incomplete": False, "colors": []}
    # Topic không có màu giữ đúng khoá cũ, nên không bị gửi lại sau khi crawler biết đọc màu.
    assert result_key("T", record) == json.dumps(["T", "GB", None, None, [], False])

    def key(legend, quote="Alphas: CP / N9"):
        return result_key("T", {**record, "colors": [{"group": "Alphas", "base": "CP", "legend": legend, "quote": quote}]})
    assert key("N9") != result_key("T", record)
    assert key("N9", "câu trích khác") == key("N9")
    assert key("WS1") != key("N9")


def test_gb_dang_mo_duoc_doc_lai_moi_ngay_du_khong_co_tra_loi(world):
    world.run()
    world.forum.edit(f"topic={URSUS}.0", b"Unit count:</strong> 25", b"Unit count:</strong> 30")
    world.run()
    assert world.llm.calls == 0
    world.clock += 25 * 3600
    world.run()
    # Nội dung đổi nên phải đọc lại, nhưng ngày vẫn thế nên không có gì để hỏi admin.
    assert world.llm.calls == 1 and len(world.entries()) == 3


@pytest.mark.parametrize("moment", ["write_entry", "update"])
def test_bi_ngat_giua_chung_khong_mat_va_khong_nhan_doi(world, monkeypatch, moment):
    """`write_entry`: ngắt trước khi mục kịp hiện ra. `update`: mục đã hiện ra nhưng trạng thái chưa kịp lưu."""
    original = getattr(Store, moment)

    def interrupted(self, *args, **values):
        if moment == "write_entry":
            (self.outbox / f".tmp-{args[0]}").mkdir()
            raise KeyboardInterrupt
        if "sent_key" in values:
            raise KeyboardInterrupt
        return original(self, *args, **values)
    with monkeypatch.context() as patch:
        patch.setattr(Store, moment, interrupted)
        with pytest.raises(KeyboardInterrupt):
            world.run()
    world.run()
    assert [n.split("-")[:2] for n in world.entries()] == [[str(t), "0001"] for t in (ENSO, RETRO, URSUS)]
    world.run()
    assert len(world.entries()) == 3 and world.status["waiting"] == 0


def test_deepseek_loi_thi_van_co_tieu_de_va_link(world):
    assert world.run(error=LlmDown("HTTP 402"))
    # Đã biết là hỏng thì không gọi thêm cho các topic sau.
    assert world.llm.calls == 1 and world.status["llmError"] == "HTTP 402"
    item = world.item(URSUS, 1)
    assert (item["topicId"], item["fields"]["name"], item["fields"]["closesOn"], item["incomplete"]) == (URSUS, "Ursus - EC & MX 65%", None, True)
    world.run(error=LlmDown("HTTP 402"))
    assert len(world.entries()) == 3
    world.run()
    assert len(world.entries()) == 6 and world.item(URSUS, 2)["fields"]["closesOn"] == "2026-12-25"


def test_da_co_ban_day_du_thi_khong_thay_bang_ban_trong(world):
    world.run()
    world.forum.edit("board=70.0", b"#msg3221182", b"#msg3299999")
    world.forum.edit(f"topic={URSUS}.0", b"Unit count:</strong> 25", b"Unit count:</strong> 30")
    world.run(error=LlmDown("HTTP 500"))
    assert len(world.entries()) == 3 and world.status["waiting"] == 1


def test_tra_loi_hong_mai_thi_thoi(world):
    for _ in range(3):
        world.run(error=BadAnswer("sai khoá"))
    assert len(world.entries()) == 3 and world.status["waiting"] == 0


def test_gioi_han_so_lan_goi_llm_moi_lan_chay(world):
    world.options = {"max_llm": 2}
    world.run()
    assert (world.llm.calls, len(world.entries()), world.status["waiting"]) == (2, 2, 1)
    world.run()
    assert (world.llm.calls, len(world.entries()), world.status["waiting"]) == (1, 3, 0)


def test_dem_lan_that_bai_lien_tiep(world):
    world.run()
    succeeded = world.status["lastSuccessAt"]
    world.forum.down = True
    for n in (1, 2, 3):
        world.clock += 3 * 3600
        assert not world.run()
        assert (world.status["consecutiveFailures"], world.status["lastSuccessAt"]) == (n, succeeded)
    world.forum.down = False
    assert world.run()
    assert world.status["consecutiveFailures"] == 0


def test_khong_co_topic_nao_la_that_bai(world):
    world.forum.pages["board=132.0"] = b"<html></html>"
    assert not world.run()
    assert world.status["topics"] == {"70": 3, "132": 0}
    assert "0 topic" in world.status["error"]


def test_topic_lam_crawler_chet_nhieu_lan_thi_bo_qua(world, monkeypatch):
    def crash(self, row):
        raise KeyboardInterrupt
    with monkeypatch.context() as patch:
        patch.setattr(Crawler, "read_posts", crash)
        for _ in range(4):
            with pytest.raises(KeyboardInterrupt):
                world.run()
    world.run()
    assert len(world.entries()) == 3 and world.item(URSUS, 1)["incomplete"]


def test_trang_mau_dung_la_trang_that(world):
    assert [t.topic_id for t in parse_board(decode(world.forum.pages["board=70.0"]), 70)] == [URSUS, RETRO, ENSO]
