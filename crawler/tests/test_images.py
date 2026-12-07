import io
import socket
import threading
import time

import pytest
from PIL import Image

import net
from geekhack import decode, parse_topic
from images import BadImage, collect, shrink
from net import FetchError, Refused, fetch, is_public


def picture(width, height, color="navy", kind="PNG"):
    out = io.BytesIO()
    Image.new("RGB", (width, height), color).save(out, kind)
    return out.getvalue()


@pytest.fixture
def internet(monkeypatch):
    """Mạng giả: `dns` cho biết mỗi tên miền trỏ tới đâu, `sites` là câu trả lời của từng địa chỉ IP."""
    dns, sites, reached = {}, {}, []

    def getaddrinfo(host, port, **_):
        answers = dns.get(host, [host])
        answer = answers.pop(0) if answers and isinstance(answers[0], list) else answers
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port)) for ip in answer]

    def create_connection(address, timeout):
        reached.append(address[0])
        ours, theirs = socket.socketpair()

        def serve():
            theirs.recv(65536)
            try:
                for part in (sites[address[0]] if callable(sites[address[0]]) else lambda: [sites[address[0]]])():
                    theirs.sendall(part)
            except OSError:
                pass
            theirs.close()
        threading.Thread(target=serve, daemon=True).start()
        return ours
    monkeypatch.setattr(net.socket, "getaddrinfo", getaddrinfo)
    monkeypatch.setattr(net.socket, "create_connection", create_connection)
    return dns, sites, reached


def ok(body):
    return b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\n\r\n" % len(body) + body


@pytest.mark.parametrize("address, expected", [
    ("151.101.1.1", True), ("2606:4700::1111", True),
    ("127.0.0.1", False), ("10.0.0.5", False), ("172.17.0.1", False), ("192.168.1.1", False), ("100.104.110.93", False),
    ("169.254.169.254", False), ("0.0.0.0", False), ("224.0.0.1", False), ("::1", False), ("fe80::1", False), ("fd00::1", False),
    ("::ffff:192.168.1.1", False), ("64:ff9b::c0a8:101", False), ("2002:c0a8:101::1", False),
    ("::ffff:0:192.168.1.1", False), ("fec0::1", False),
])
def test_chi_dia_chi_cong_khai(address, expected):
    assert is_public(address) is expected


@pytest.mark.parametrize("url", ["file:///etc/passwd", "ftp://a.example/x", "gopher://a.example", "http://a.example:8080/x", "http://user:pass@a.example/", "http:///x"])
def test_chi_http_va_https(url, internet):
    with pytest.raises(Refused):
        fetch(url, max_bytes=10)
    assert internet[2] == []


@pytest.mark.parametrize("answer", [["192.168.1.1"], ["151.101.1.1", "10.0.0.1"]])
def test_ten_mien_tro_ve_mang_noi_bo_bi_chan(answer, internet):
    dns, _, reached = internet
    dns["a.example"] = answer
    with pytest.raises(Refused):
        fetch("http://a.example/x.png", max_bytes=10)
    assert reached == []


def test_chuyen_huong_ve_mang_noi_bo_bi_chan(internet):
    dns, sites, reached = internet
    dns["a.example"] = ["151.101.1.1"]
    sites["151.101.1.1"] = b"HTTP/1.1 302 Found\r\nLocation: http://169.254.169.254/latest\r\nContent-Length: 0\r\n\r\n"
    with pytest.raises(Refused):
        fetch("http://a.example/x.png", max_bytes=10)
    assert reached == ["151.101.1.1"]


def test_noi_dung_dia_chi_da_kiem_tra_du_dns_doi_sau_do(internet):
    dns, sites, reached = internet
    dns["a.example"] = [["151.101.1.1"], ["127.0.0.1"]]
    sites["151.101.1.1"] = ok(b"anh")
    assert fetch("http://a.example/x.png", max_bytes=10)[0] == b"anh"
    assert reached == ["151.101.1.1"]


@pytest.mark.parametrize("reply", [ok(b"x" * 100), b"HTTP/1.1 200 OK\r\n\r\n" + b"x" * 100])
def test_gioi_han_dung_luong_ca_khi_khong_khai_truoc(reply, internet):
    internet[0]["a.example"], internet[1]["151.101.1.1"] = ["151.101.1.1"], reply
    with pytest.raises(Refused):
        fetch("http://a.example/x.png", max_bytes=50)


def drip(start, byte):
    def parts():
        yield start
        while True:
            time.sleep(0.05)
            yield byte
    return parts


@pytest.mark.parametrize("url, reply", [
    ("http://a.example/x.png", drip(b"HTTP/1.1 200 OK\r\nX-A: ", b"a")),
    ("http://a.example/x.png", drip(b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n", b"0")),
    ("http://a.example/x.png", drip(b"HTTP/1.1 200 OK\r\n\r\n", b"a")),
    ("http://a.example/x.png", drip(b"HTTP/1.1 200 OK\r\nContent-Length: 900\r\n\r\n", b"a")),
    ("https://a.example/x.png", drip(b"\x16\x03\x03\x40\x00", b"\x00")),
], ids=["header", "do-dai-khuc", "noi-dung", "noi-dung-co-khai-do-dai", "bat-tay-tls"])
def test_tra_loi_nho_giot_bi_cat_dung_gio(url, reply, internet):
    internet[0]["a.example"], internet[1]["151.101.1.1"] = ["151.101.1.1"], reply
    started = time.monotonic()
    with pytest.raises(FetchError, match="tải quá lâu"):
        fetch(url, max_bytes=1000, timeout=0.3, deadline=0.6)
    assert 0.5 < time.monotonic() - started < 2


def test_gioi_han_gio_tinh_chung_cho_moi_chang_va_moi_dia_chi(internet, monkeypatch):
    dns, sites, reached = internet
    dns["a.example"] = ["151.101.1.1"]

    def slow_redirect():
        time.sleep(0.25)
        yield b"HTTP/1.1 302 Found\r\nLocation: http://a.example/x\r\nContent-Length: 0\r\n\r\n"
    sites["151.101.1.1"] = slow_redirect
    with pytest.raises(FetchError, match="tải quá lâu"):
        fetch("http://a.example/x.png", max_bytes=10, timeout=5, deadline=0.6)
    assert len(reached) == 3

    waits = []

    def unreachable(address, timeout):
        waits.append(timeout)
        time.sleep(timeout)
        raise TimeoutError
    monkeypatch.setattr(net.socket, "create_connection", unreachable)
    dns["a.example"] = [f"151.101.1.{i}" for i in range(1, 200)]
    with pytest.raises(FetchError, match="tải quá lâu"):
        fetch("http://a.example/x.png", max_bytes=10, timeout=0.2, deadline=0.5)
    assert len(waits) == 3 and sum(waits) < 0.6


@pytest.mark.parametrize("url", ["http://exa mple/x.png", "http://a\x7f.example/x.png", "http://[::1/x.png"])
def test_link_hong_la_refused(url, internet):
    with pytest.raises(Refused, match="link hỏng"):
        fetch(url, max_bytes=10)
    assert internet[2] == []


def test_mot_anh_loi_kieu_gi_cung_chi_bo_anh_do():
    def get(url, **_):
        if url == "http://x/1":
            raise RuntimeError("lỗi chưa lường tới")
        return picture(900, 600), {}
    assert len(collect(["http://x/1", "http://x/2"], None, get)) == 1


def test_ma_loi_http(internet):
    internet[0]["a.example"], internet[1]["151.101.1.1"] = ["151.101.1.1"], b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n"
    with pytest.raises(FetchError) as caught:
        fetch("http://a.example/x.png", max_bytes=50)
    assert caught.value.status == 404


def test_thu_nho_thanh_webp():
    image = Image.open(io.BytesIO(shrink(picture(3200, 1800))))
    assert (image.format, image.size) == ("WEBP", (1600, 900))


@pytest.mark.parametrize("raw", [b"<svg/>", b"", picture(300, 200), picture(2000, 300), picture(800, 600, kind="GIF"), picture(800, 600)[:200], picture(8000, 6000)])
def test_anh_hong_la_hoac_qua_lon_bi_bo(raw):
    with pytest.raises(BadImage):
        shrink(raw)


def test_toi_da_nam_anh_de_admin_chon_bia():
    """Ảnh đầu bài hay là logo, nên phải đưa thêm ảnh khác chứ không chỉ ảnh đầu."""
    colors = ["red", "red", "green", "blue", "white", "black", "pink"]
    pictures = {"http://x/logo": picture(400, 100), "http://x/hong": b"?", **{f"http://x/{i}": picture(900, 600, c) for i, c in enumerate(colors)}}
    photos = collect(list(pictures), None, lambda url, **_: (pictures[url], {}))
    assert len(photos) == len(set(photos)) == 5


def test_host_cham_khong_giu_ca_luot_chay():
    now = [0]

    def slow(url, **_):
        now[0] += 50
        return picture(900, 600, (now[0], 0, 0)), {}
    assert len(collect([f"http://x/{i}" for i in range(9)], None, slow, lambda: now[0])) == 3


def test_trang_that_cho_nhieu_hon_mot_anh(raw_page):
    images = parse_topic(decode(raw_page("topic-127337.html")), 127337).posts[0].images
    assert images[0] == "https://i.ibb.co/FqwGrJDV/Title.jpg" and len(images) > 5
