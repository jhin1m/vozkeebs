"""Tải qua HTTP, chỉ tới địa chỉ công khai.

Link ảnh do người lạ viết trong bài, còn crawler chạy trong mạng nhà. Vì vậy mỗi chặng chuyển hướng đều phân giải
tên miền, kiểm tra địa chỉ rồi nối thẳng tới đúng địa chỉ đó, để DNS đổi câu trả lời giữa chừng cũng không lọt.
"""
import http.client
import ipaddress
import socket
import ssl
import time
from urllib.parse import quote, urljoin, urlsplit

USER_AGENT = "Mozilla/5.0 (compatible; keyboard-catalog/1.0)"
MAX_REDIRECTS = 5
_TLS = ssl.create_default_context()
# Các dải này gói một địa chỉ IPv4 bất kỳ bên trong, nên có thể dẫn về mạng nội bộ.
_WRAPPED_V4 = [ipaddress.ip_network(n) for n in ("64:ff9b::/96", "64:ff9b:1::/48", "2002::/16", "2001::/32", "::/96")]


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
        elif any(ip in net for net in _WRAPPED_V4):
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


def _connect(host, port, timeout):
    last = None
    for address in resolve(host, port):
        try:
            return socket.create_connection((address, port), timeout=timeout)
        except OSError as error:
            last = error
    raise FetchError(f"không kết nối được: {type(last).__name__}")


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
    """Trả về `(nội dung, header)`. Quá dung lượng, quá giờ hay mã khác 200 đều là `FetchError`."""
    ends_at = time.monotonic() + deadline
    for _ in range(MAX_REDIRECTS + 1):
        parts, port, target = _split(url)
        connection = http.client.HTTPConnection(parts.hostname, port, timeout=timeout)
        try:
            connection.sock = _connect(parts.hostname, port, timeout)
            if parts.scheme == "https":
                connection.sock = _TLS.wrap_socket(connection.sock, server_hostname=parts.hostname)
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
                if time.monotonic() > ends_at:
                    raise FetchError("tải quá lâu")
            return bytes(body), response.headers
        except (OSError, http.client.HTTPException, ValueError) as error:
            # Không đưa nội dung lỗi gốc ra ngoài: nó có thể chứa header đã gửi.
            raise FetchError(f"lỗi mạng: {type(error).__name__}") from None
        finally:
            connection.close()
    raise Refused("chuyển hướng quá nhiều lần")
