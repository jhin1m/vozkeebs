"""Tải qua HTTP, chỉ tới địa chỉ công khai.

Link ảnh do người lạ viết trong bài, còn crawler chạy trong mạng nhà. Vì vậy mỗi chặng chuyển hướng đều phân giải
tên miền, kiểm tra địa chỉ rồi nối thẳng tới đúng địa chỉ đó, để DNS đổi câu trả lời giữa chừng cũng không lọt.
"""
import http.client
import ipaddress
import socket
import ssl
import threading
import time
from urllib.parse import quote, urljoin, urlsplit

USER_AGENT = "Mozilla/5.0 (compatible; keyboard-catalog/1.0)"
MAX_REDIRECTS = 5
_TLS = ssl.create_default_context()
# Python coi các dải này là công khai, nhưng chúng gói một địa chỉ IPv4 bất kỳ bên trong, hoặc là mạng nội bộ kiểu cũ (fec0::/10).
_PRIVATE_V6 = [ipaddress.ip_network(n) for n in ("64:ff9b::/96", "64:ff9b:1::/48", "2002::/16", "2001::/32", "::/96", "::ffff:0:0:0/96", "fec0::/10")]


class FetchError(Exception):
    def __init__(self, message, status=None, retry_after=None):
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


class Refused(FetchError):
    """Tải lại cũng vô ích: địa chỉ nội bộ, link hỏng, file quá nặng."""


def is_public(address):
    ip = ipaddress.ip_address(address.split("%")[0])
    if ip.version == 6:
        if ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        elif any(ip in net for net in _PRIVATE_V6):
            return False
    return ip.is_global and not ip.is_multicast


def resolve(host, port):
    try:
        found = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (OSError, UnicodeError) as error:
        raise FetchError(f"không phân giải được tên miền: {type(error).__name__}") from None
    addresses = list(dict.fromkeys(entry[4][0] for entry in found))
    # Một địa chỉ nội bộ lẫn trong danh sách là đủ để nghi ngờ cả tên miền.
    if not addresses or not all(is_public(a) for a in addresses):
        raise Refused("địa chỉ không công khai")
    return sorted(addresses, key=lambda a: ":" in a)


def _connect(host, port, timeout, ends_at):
    last = None
    for address in resolve(host, port):
        # Một tên miền có thể trỏ tới hàng trăm địa chỉ không trả lời.
        left = ends_at - time.monotonic()
        if left <= 0:
            raise FetchError("tải quá lâu")
        try:
            return socket.create_connection((address, port), timeout=min(timeout, left))
        except OSError as error:
            last = error
    raise FetchError(f"không kết nối được: {type(last).__name__}")


def _cut(sock):
    try:
        # Hàm của lớp gốc: `SSLSocket.shutdown` còn xoá trạng thái TLS mà luồng kia đang dùng.
        socket.socket.shutdown(sock, socket.SHUT_RDWR)
    except OSError:
        pass  # Đã đóng từ trước.


def _split(url):
    try:
        parts = urlsplit(url)
        port = parts.port or (443 if parts.scheme == "https" else 80)
    except ValueError:
        raise Refused("link hỏng") from None
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise Refused("chỉ nhận http và https")
    if parts.username is not None or port not in (80, 443):
        raise Refused("link có tài khoản hoặc cổng lạ")
    target = quote(parts.path or "/", safe="/%:@!$&'()*+,;=~-._") + (f"?{quote(parts.query, safe='/%:@!$&()*+,;=~-._?')}" if parts.query else "")
    return parts, port, target


def fetch(url, *, max_bytes, timeout=30, deadline=90, data=None, headers=None):
    """Trả về `(nội dung, header)`. Quá dung lượng, quá giờ hay mã khác 200 đều là `FetchError`.

    `timeout` tính lại sau mỗi byte nhận được, nên `deadline` mới là giới hạn thật: tới giờ thì kết nối bị cắt, dù đang ở
    bước bắt tay TLS, đọc header hay đọc nội dung.
    """
    ends_at = time.monotonic() + deadline
    for _ in range(MAX_REDIRECTS + 1):
        parts, port, target = _split(url)
        connection = sock = timer = None
        try:
            connection = http.client.HTTPConnection(parts.hostname, port, timeout=timeout)
            sock = _connect(parts.hostname, port, timeout, ends_at)
            if parts.scheme == "https":
                sock = _TLS.wrap_socket(sock, server_hostname=parts.hostname, do_handshake_on_connect=False)
            timer = threading.Timer(max(0, ends_at - time.monotonic()), _cut, [sock])
            timer.daemon = True
            timer.start()
            if parts.scheme == "https":
                sock.do_handshake()
            connection.sock = sock
            connection.request("POST" if data is not None else "GET", target, body=data,
                               headers={"Host": parts.netloc, "User-Agent": USER_AGENT, "Accept-Encoding": "identity", **(headers or {})})
            response = connection.getresponse()
            if response.status in (301, 302, 303, 307, 308) and data is None:
                url = urljoin(url, response.headers.get("Location", ""))
                continue
            if response.status != 200:
                raise FetchError(f"HTTP {response.status}", response.status, response.headers.get("Retry-After"))
            if int(response.headers.get("Content-Length") or 0) > max_bytes:
                raise Refused("quá nặng")
            body = bytearray()
            while chunk := response.read1(65536):
                body += chunk
                if len(body) > max_bytes:
                    raise Refused("quá nặng")
            # Không khai độ dài thì kết nối bị cắt trông giống như đã nhận đủ.
            if time.monotonic() >= ends_at:
                raise FetchError("tải quá lâu")
            return bytes(body), response.headers
        except http.client.InvalidURL:
            raise Refused("link hỏng") from None
        except (OSError, http.client.HTTPException, ValueError) as error:
            if time.monotonic() >= ends_at:
                raise FetchError("tải quá lâu") from None
            # Không đưa nội dung lỗi gốc ra ngoài: nó có thể chứa header đã gửi.
            raise FetchError(f"lỗi mạng: {type(error).__name__}") from None
        finally:
            if timer:
                timer.cancel()
            for opened in (connection, sock):
                if opened:
                    opened.close()
    raise Refused("chuyển hướng quá nhiều lần")
