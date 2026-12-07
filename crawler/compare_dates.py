"""So ngày crawler đọc được với IC/GB đã nhập tay trong seed/projects.json. Gọi DeepSeek thật, tốn khoảng vài cent.

    DEEPSEEK_API_KEY=... uv run --python 3.13 --with-requirements crawler/requirements.txt crawler/compare_dates.py bang.md [thư mục HTML đã lưu]
"""
import json
import os
import sys
from pathlib import Path

from extract import DeepSeek, compose
from geekhack import Geekhack, decode, parse_topic, topic_url
from validate import build

PAIRS = (("start", "opensOn"), ("end", "closesOn"))


def main():
    out, saved = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
    projects = json.loads((Path(__file__).parent.parent / "seed/projects.json").read_bytes())
    llm = DeepSeek(os.environ["DEEPSEEK_API_KEY"].strip(), os.environ.get("DEEPSEEK_MODEL") or "deepseek-flash", (0.3, 0.006, 1.2))
    geekhack, rows, silent, answers = Geekhack(), [], 0, {}
    for project in projects:
        topic = project["id"]
        page = decode((saved / f"t{topic}.html").read_bytes()) if saved else geekhack.page(topic_url(topic))
        parsed = parse_topic(page, topic)
        document, passages, links, _ = compose(parsed.title, parsed.posts)
        answers[topic] = llm.read(document)
        record = build(answers[topic], parsed.title, parsed.posts[0].author, passages, links)
        for manual, name in PAIRS:
            theirs, ours = project[manual], record["fields"][name]
            flags = [f["text"] for f in record["flags"] if f["field"] == name]
            same = theirs == ours
            silent += not same and not flags
            verdict = "khớp" if same else "lệch, có cờ" if flags else "LỆCH, KHÔNG CỜ"
            cells = (topic, project["name"], "mở" if name == "opensOn" else "đóng", theirs or "", ours or "", verdict, "; ".join(flags), record["evidence"].get(name, ""))
            rows.append("| " + " | ".join(str(c).replace("|", "\\|") for c in cells) + " |")
            print(*cells, sep=" | ", flush=True)
    out.write_text("\n".join(["| Topic | Tên | Ngày | Nhập tay | Crawler | Kết quả | Cờ | Câu gốc |", "|---|---|---|---|---|---|---|---|", *rows, ""]))
    if saved:
        (saved / "answers.json").write_text(json.dumps(answers, ensure_ascii=False, indent=1))
    print(f"{len(rows)} ngày, lệch mà không có cờ: {silent}. Gọi LLM {llm.calls} lần, khoảng ${llm.cost:.4f}.")
    sys.exit(1 if silent else 0)


if __name__ == "__main__":
    main()
