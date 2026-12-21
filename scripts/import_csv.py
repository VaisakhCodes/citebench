import csv
import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT_DIR / "data" / "questions.csv"
JSON_PATH = ROOT_DIR / "data" / "evals.json"

VALID_TYPES = {"easy", "needs two pages", "tricky wording", "trap"}


def convert_csv():
    if not CSV_PATH.exists():
        sample = (
            "id,type,question,expected_answer,expected_pages\n"
            "Q01,easy,What is backpropagation?,Computes loss gradients via chain rule.,29\n"
            "Q05,needs two pages,How do residual connections work?,Adds input x to F(x) across blocks.,52|53\n"
            "Q09,trap,What is the canteen menu?,REFUSAL_EXPECTED: Not in document.,\n"
        )
        CSV_PATH.write_text(sample, encoding="utf-8")
        print(f"Created template {CSV_PATH}. Fill your 50 rows and run this script again.")
        return

    items = []
    with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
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