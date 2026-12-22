import csv
import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT_DIR / "data" / "questions.csv"
JSON_PATH = ROOT_DIR / "data" / "evals.json"

VALID_TYPES = {"easy", "needs two pages", "tricky wording", "trap"}


def read_csv_rows(path: Path):
    raw_head = path.read_bytes()[:4]
    if raw_head.startswith(b"PK\x03\x04"):
        raise ValueError(f"{path} appears to be a binary .xlsx workbook, not a plain UTF-8 CSV.")

    for enc in ("utf-8-sig", "cp1252"):
        try:
            with path.open("r", encoding=enc, newline="") as f:
                rows = list(csv.DictReader(f))
            if enc != "utf-8-sig":
                print(f"Warning: read {path} using {enc} fallback. Prefer UTF-8 CSV.")
            return rows
        except UnicodeDecodeError:
            continue
    raise ValueError(f"Could not decode {path} as UTF-8 or Windows-1252.")


def convert_csv():
    if not CSV_PATH.exists():
        sample = (
            "id,type,question,expected_answer,expected_pages\n"
            "Q01,easy,What is backpropagation?,Computes loss gradients via chain rule.,42\n"
            "Q21,needs two pages,How do residual connections work?,Adds input x to F(x) across blocks.,87|89\n"
            "Q41,trap,What is the canteen menu?,REFUSAL_EXPECTED: Not in document.,\n"
        )
        CSV_PATH.write_text(sample, encoding="utf-8")
        print(f"Created template {CSV_PATH}. Fill your 50 rows and run this script again.")
        return

    rows = read_csv_rows(CSV_PATH)
    items = []
    for row in rows:
        q_type = (row.get("type") or "").strip().lower()
        if q_type not in VALID_TYPES:
            raise ValueError(f"Invalid type '{q_type}' in row {row.get('id')}. Must be one of {VALID_TYPES}")
        raw_pages = (row.get("expected_pages") or "").strip()
        pages = [int(p.strip()) for p in raw_pages.split("|") if p.strip()] if raw_pages else []
        items.append({
            "id": (row.get("id") or f"Q{len(items)+1:02d}").strip(),
            "type": q_type,
            "question": (row.get("question") or "").strip(),
            "expected_answer": (row.get("expected_answer") or "").strip(),
            "expected_pages": pages,
        })

    JSON_PATH.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Successfully exported {len(items)} questions to {JSON_PATH}")


if __name__ == "__main__":
    convert_csv()