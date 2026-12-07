# /// script
# dependencies = ["openpyxl==3.1.5"]
# ///
"""Chuyển file xlsx "Endgame" thành JSON cho seed và sheet:diff. Tách khoảng giá USD; tên tô vàng là hàng hiếm."""
import json
import re
import sys
import unicodedata

import openpyxl

LAYOUTS = {"60": "60", "65": "65", "75": "75", "TKL": "TKL"}
YELLOW = "FFFFFF00"


def text(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def slug(name):
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name).strip("-")


def usd_range(cell):
    """"$480 SGD (~$360 USD)" chỉ lấy 360: dấu $ kèm mã tiền khác không phải USD."""
    found = re.findall(r"\$\s?(\d[\d,]*(?:\.\d+)?)(?![\d,.])(?!\s*(?:SGD|CAD|AUD|HKD|NTD|TWD)\b)", cell)
    prices = [round(float(x.replace(",", ""))) for x in found]
    return [min(prices), max(prices)] if prices else None


def read(path):
    boards = []
    for sheet in openpyxl.load_workbook(path):
        layout = LAYOUTS.get(sheet.title) or ("Alice" if "Alice" in sheet.title else "1800")
        started = False
        for row in sheet.iter_rows():
            v = [text(c.value) for c in row[:8]] + [""] * 8
            if v[0] == "STT":
                started = True
                continue
            if not started or not v[1]:
                continue
            fill = row[1].fill
            boards.append({
                "id": f"{layout.lower()}-{slug(v[1])}", "layout": layout, "name": v[1], "maker": v[2], "mount": v[3],
                "ship": v[4].removesuffix(".0"), "retailText": v[5], "marketText": v[6],
                "retail": usd_range(v[5]), "market": usd_range(v[6]),
                "notes": [x.strip(" -") for x in v[7].split("\n") if x.strip(" -")],
                "rare": bool(fill and fill.fill_type == "solid" and fill.fgColor.rgb == YELLOW),
            })
    return boards


if __name__ == "__main__":
    source, target = sys.argv[1:3]
    boards = read(source)
    with open(target, "w") as f:
        json.dump(boards, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{len(boards)} phím, {sum(b['rare'] for b in boards)} hàng hiếm, "
          f"{sum(bool(b['retail'] and b['market']) for b in boards)} phím đủ hai mức giá")
    unread = [(b["name"], b[k]) for b in boards for k in ("retailText", "marketText")
              if b[k] not in ("", "~") and not b[k.replace("Text", "")]]
    if unread:
        print("Có chữ nhưng không tách được giá USD:", unread)
