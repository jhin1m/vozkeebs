"""Tải ảnh trong bài rồi thu nhỏ thành WebP. App còn xử lý lại một lần nữa trước khi cho admin xem."""
import io
import time
import warnings

from PIL import Image

from net import fetch

MAX_PHOTOS = 5
# Logo, banner và ảnh lỗi chiếm một phần, nên thử nhiều hơn số cần lấy.
MAX_TRIES = 12
MAX_BYTES = 20_000_000
# Container chỉ có 512 MB; 40 triệu điểm ảnh RGBA đã là 160 MB khi bung ra.
MAX_PIXELS = 40_000_000
SIZE = 1600
# Một host ảnh chậm không được giữ cả lượt chạy.
MAX_SECONDS = 120


class BadImage(Exception):
    pass


def shrink(raw):
    """Ảnh gốc thành WebP, hoặc `BadImage` khi hỏng, quá lớn hay không hợp làm ảnh bìa."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", Image.DecompressionBombWarning)
            image = Image.open(io.BytesIO(raw), formats=("JPEG", "PNG", "WEBP"))
        width, height = image.size
        if width * height > MAX_PIXELS:
            raise BadImage("quá nhiều điểm ảnh")
        if width < 600 or not 0.6 < width / height < 2.6:
            raise BadImage("nhỏ hoặc quá dài")
        image.draft("RGB", (SIZE, SIZE))
        image.thumbnail((SIZE, SIZE))
        out = io.BytesIO()
        image.convert("RGB").save(out, "WEBP", quality=85)
        return out.getvalue()
    except BadImage:
        raise
    except Exception as error:
        raise BadImage(type(error).__name__) from None


def collect(urls, geekhack, get=fetch, clock=time.monotonic):
    """Tối đa 5 ảnh theo thứ tự trong bài."""
    photos, ends_at = [], clock() + MAX_SECONDS
    for url in urls[:MAX_TRIES]:
        if len(photos) == MAX_PHOTOS or clock() > ends_at:
            break
        try:
            on_forum = url.startswith("https://geekhack.org/")
            raw = geekhack.download(url, MAX_BYTES) if on_forum else get(url, max_bytes=MAX_BYTES, timeout=15, deadline=40)[0]
            photo = shrink(raw)
        except Exception:
            # Link và file do người lạ đưa: hỏng kiểu gì cũng chỉ bỏ tấm này, không dừng cả lượt chạy.
            continue
        if photo not in photos:
            photos.append(photo)
    return photos
