"""Chuyển docs/progress.md thành các file JSON cho dashboard tiến độ (artifact "Data").

    .\\.venv\\Scripts\\python.exe scripts\\progress_to_json.py

Ghi vào data/progress-dashboard/ (đã gitignore): status, phases, tasks, decisions, issues.
Mỗi file là {rows, meta}: rows = mảng object (1 object = 1 dòng); meta mang mã nguồn script này
và tên file đầu vào, để người xem dashboard thấy số liệu được tạo thế nào. Chỉ đọc progress.md.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "docs" / "progress.md"
OUT = ROOT / "data" / "progress-dashboard"


def clean(text: str) -> str:
    """Bỏ định dạng Markdown (**, `) để hiển thị chữ thường."""
    return re.sub(r"\s+", " ", text.replace("**", "").replace("`", "")).strip()


def sections(md: str) -> dict[str, str]:
    """{tiêu đề ## hoặc ###: nội dung} theo thứ tự xuất hiện."""
    out: dict[str, str] = {}
    current = None
    for line in md.splitlines():
        m = re.match(r"^(#{2,3}) (.+)$", line)
        if m:
            current = m.group(2).strip()
            out[current] = ""
        elif current is not None:
            out[current] += line + "\n"
    return out


def table(body: str) -> list[list[str]]:
    """Các dòng dữ liệu của bảng Markdown đầu tiên trong body (bỏ dòng tiêu đề và ---)."""
    rows = [ln for ln in body.splitlines() if ln.strip().startswith("|")]
    cells = [[c.strip() for c in ln.strip().strip("|").split("|")] for ln in rows]
    return [r for r in cells[1:] if not all(re.fullmatch(r":?-+:?", c) for c in r)]


def find(secs: dict[str, str], prefix: str) -> str:
    for title, body in secs.items():
        if title.startswith(prefix):
            return body
    raise SystemExit(f"progress.md thiếu mục bắt đầu bằng '{prefix}'")


def build(md: str) -> dict[str, list[dict]]:
    secs = sections(md)
    updated = re.search(r"Cập nhật lần cuối:\s*(\S+)", md)
    cur = [ln for ln in find(secs, "Phiên hiện tại").splitlines() if ln.strip()]
    doing = [clean(ln[2:]) for ln in find(secs, "Việc đang làm dở").splitlines()
             if ln.startswith("- ")]
    status = [{
        "updated": updated.group(1) if updated else None,
        "current": clean(cur[0]) if cur else "",
        "next": clean(cur[1]) if len(cur) > 1 else "",
        "branch": clean(cur[2]) if len(cur) > 2 else "",
        "in_progress": " · ".join(doing),
    }]

    phases = [{"phase": r[0], "goal": clean(r[1]), "status": clean(r[2])}
              for r in table(find(secs, "Các phiên"))]

    tasks = []
    for title, body in secs.items():
        m = re.match(r"Phiên (\d+)\s*[–-]\s*(.+)", title)
        if m and "|" in body:
            for r in table(body):
                tasks.append({"phase": m.group(1), "task": clean(r[0]), "commit": clean(r[1])})

    decisions = [{"date": r[0], "question": clean(r[1]), "answer": clean(r[2])}
                 for r in table(find(secs, "Quyết định người dùng"))]

    order = {"Cần bạn làm": 1, "Trung bình": 2, "Nhỏ": 3, "Thông tin": 4}
    issues = [{"issue": clean(r[0]), "area": clean(r[1]), "severity": clean(r[2]),
               "severity_order": order.get(clean(r[2]), 9)}
              for r in table(find(secs, "Lỗi / vấn đề còn mở"))]

    return {"status": status, "phases": phases, "tasks": tasks,
            "decisions": decisions, "issues": issues}


def main() -> None:
    data = build(SRC.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    meta = [{"label": "progress_to_json.py", "value": Path(__file__).read_text(encoding="utf-8"),
             "type": "code", "lang": "python"},
            {"label": "Input", "value": "docs/progress.md"}]
    for name, rows in data.items():
        (OUT / f"{name}.json").write_text(
            json.dumps({"rows": rows, "meta": meta}, ensure_ascii=False, indent=1),
            encoding="utf-8")
    counts = {k: len(v) for k, v in data.items()}
    print(json.dumps({"out": str(OUT), **counts}, ensure_ascii=False))
    if not data["phases"] or not data["tasks"]:
        sys.exit("progress.md không có bảng phiên hoặc việc đã xong")


if __name__ == "__main__":
    main()
