import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))

PAGES = Path(__file__).parent / "pages"


@pytest.fixture
def raw_page():
    """Trang geekhack thật đã lưu, chỉ bỏ mã phiên trong link."""
    return lambda name: (PAGES / name).read_bytes()


@pytest.fixture
def answers():
    """Câu trả lời thật của deepseek-flash cho các trang đã lưu. Chúng có từ trước khi prompt hỏi màu, nên `colors` là `[]`."""
    return {int(k): {**v, "colors": v.get("colors", [])} for k, v in json.loads((PAGES / "answers.json").read_bytes()).items()}
