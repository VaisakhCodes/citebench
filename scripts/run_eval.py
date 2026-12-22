import os
import sys
import json
import asyncio
import argparse
from datetime import datetime, timezone
from pathlib import Path
from collections import Counter
import httpx
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from api.evaluator import EvalQuestion, evaluate_single_item

load_dotenv(ROOT_DIR / ".env")


async def run_benchmark(label: str, config_note: str, delay: float, limit: int):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_google_ai_studio_api_key_here":
        print("ERROR: Set your real GEMINI_API_KEY inside .env before running.")
        sys.exit(1)

    target_url = os.getenv("TARGET_RAG_URL", "https://docucite-rag-kappa.vercel.app")
    evals_path = ROOT_DIR / "data" / "evals.json"
    history_path = ROOT_DIR / "data" / "eval-history.json"

    raw_items = json.loads(evals_path.read_text(encoding="utf-8"))
    if limit > 0:
        raw_items = raw_items[:limit]
    questions = [EvalQuestion(**item) for item in raw_items]

    print(f"\n=== CiteBench Live Evaluation ===")
    print(f"Run Label : {label}")
    print(f"Config    : {config_note}")
    print(f"Target    : {target_url}")
    print(f"Questions : {len(questions)}\n")

    results = []
    error_count = 0
    async with httpx.AsyncClient() as client:
        for idx, item in enumerate(questions, start=1):
            try:
                res = await evaluate_single_item(client, target_url, api_key, item)
                results.append(res.model_dump())
                status = "PASS" if res.overall_passed else f"FAIL ({res.failure_category})"
                print(f"[{idx:02d}/{len(questions):02d}] {item.id} ({item.type}) -> {status} | Cited: {res.cited_pages} vs Exp: {res.expected_pages} | {res.latency_ms}ms")
                print(f"        Judge: {res.judge_reason}")
            except Exception as exc:
                error_count += 1
                err_detail = str(exc).strip() or "no message"
                print(f"[{idx:02d}/{len(questions):02d}] {item.id} -> ERROR ({type(exc).__name__}): {err_detail}")
            if idx < len(questions):
                await asyncio.sleep(delay)

    total = len(results)
    passed_count = sum(1 for r in results if r["overall_passed"])
    page_exact_count = sum(1 for r in results if r["page_exact_match"])
    page_contains_count = sum(1 for r in results if r["page_contains_expected"])
    avg_latency = int(sum(r["latency_ms"] for r in results) / total) if total else 0

    by_type = {}
    for q_type in ["easy", "needs two pages", "tricky wording", "trap"]:
        subset = [r for r in results if r["type"] == q_type]
        if subset:
            p = sum(1 for r in subset if r["overall_passed"])
            by_type[q_type] = {
                "passed": p,
                "total": len(subset),
                "accuracy_pct": round((p / len(subset)) * 100, 1),
            }

    failure_counts = dict(Counter(r["failure_category"] for r in results if r["failure_category"] != "none"))

    history = json.loads(history_path.read_text(encoding="utf-8")) if history_path.exists() else []
    run_record = {
        "run_id": f"run-{len(history) + 1:02d}",
        "label": label,
        "config_note": config_note,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "target_url": target_url,
        "summary": {
            "passed": passed_count,
            "total": total,
            "accuracy_pct": round((passed_count / total) * 100, 1) if total else 0.0,
            "page_exact_pct": round((page_exact_count / total) * 100, 1) if total else 0.0,
            "page_contains_pct": round((page_contains_count / total) * 100, 1) if total else 0.0,
            "avg_latency_ms": avg_latency,
            "by_type": by_type,
            "failures": failure_counts,
        },
        "results": results,
    }

    history.append(run_record)
    history_path.write_text(json.dumps(history, indent=2, ensure_ascii=False), encoding="utf-8")

    print("\n=== Summary ===")
    print(f"Score         : {passed_count}/{total} ({run_record['summary']['accuracy_pct']}%) | Network Errors: {error_count}")
    print(f"Page Match    : {run_record['summary']['page_contains_pct']}% (Exact: {run_record['summary']['page_exact_pct']}%)")
    print(f"Avg Latency   : {avg_latency} ms")
    print(f"Failures      : {failure_counts}")
    print(f"Saved to      : {history_path}\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run CiteBench evaluation against live DocuCite endpoint.")
    parser.add_argument("--label", default="Run #1: Baseline", help="Label for this evaluation run")
    parser.add_argument("--config", default="chunk_size=400w, overlap=50w, top_k=5, strict refusal prompt", help="Configuration summary")
    parser.add_argument("--delay", type=float, default=4.0, help="Delay in seconds between live requests")
    parser.add_argument("--limit", type=int, default=0, help="Optional limit on number of questions (0 = all)")
    args = parser.parse_args()

    asyncio.run(run_benchmark(args.label, args.config, args.delay, args.limit))