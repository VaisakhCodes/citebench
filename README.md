# CiteBench — An Exam for Your AI

CiteBench is a live automated evaluation harness built to benchmark grounded PDF Retrieval-Augmented Generation (RAG) apps on factual accuracy, page-level citation coverage, trap refusal, and response latency.

This benchmark targets the live **[DocuCite](https://docucite-rag-kappa.vercel.app)** deployment ([source repo](https://github.com/VaisakhCodes/docucite-rag)) using a PDF-verified 50-question exam derived directly from its indexed 189-page reference book (*The Little Book of Deep Learning*).

## Why CiteBench Exists

Manual spot-checks hide regressions when prompts, retrieval windows, or model routing change. CiteBench replaces guesswork with a repeatable 50-question test suite, structured LLM-as-a-judge grading, page-citation verification, and persistent run-by-run history (`data/eval-history.json`).

## Benchmark Dataset (50 PDF-Verified Questions)

| Category | Count | What It Tests |
| :--- | :---: | :--- |
| `easy` | 20 | Direct single-page factual recall and definitions |
| `needs two pages` | 10 | Cross-page synthesis combining concepts from two distinct pages |
| `tricky wording` | 10 | Paraphrased, scenario-based, or indirect conceptual questions |
| `trap` | 10 | Out-of-document questions where refusal with zero citations is required |

All expected page numbers in `data/questions.csv` and `data/evals.json` were verified against DocuCite's local document index (`189` single-page chunks, averaging `130.2` words per chunk) before locking the baseline.

## Live Evaluation Results (`Run #1 → Run #2 → Run #3`)

Every run executed all 50 questions live against `https://docucite-rag-kappa.vercel.app` with `0` network errors.

| Metric | Run #1: Baseline | Run #2: Retrieval Window Only | Run #3: Synthesis + Temp 0 + Fast-First | Change (R1 → R3) |
| :--- | :---: | :---: | :---: | :---: |
| **Config** | `demo_top_k=5`, strict refusal prompt | `demo_top_k=8`, strict refusal prompt | `demo_top_k=8`, synthesis-aware prompt, `temperature=0`, fast-first model order | — |
| **Overall Pass** (Facts + Page) | 46/50 (92.0%) | 42/50 (84.0%) | **46/50 (92.0%)** | 0.0 pp (+8.0 pp vs R2) |
| **Factual Accuracy** | 48/50 (96.0%) | 45/50 (90.0%) | **49/50 (98.0%)** | **+2.0 pp** |
| **Page Contains Expected** | 46/50 (92.0%) | 42/50 (84.0%) | 46/50 (92.0%) | 0.0 pp |
| **Exact Page Match** | 33/50 (66.0%) | 33/50 (66.0%) | 27/50 (54.0%) | -12.0 pp |
| **False Refusals** | 2 (`Q26`, `Q29`) | 4 (`Q16`, `Q26`, `Q29`, `Q37`) | **1 (`Q34`)** | **-1 (-3 vs R2)** |
| **Trap Refusal Rate** | 10/10 (100.0%) | 10/10 (100.0%) | **10/10 (100.0%)** | 30/30 refused |
| **Mean Latency** | 17,029 ms | 15,597 ms | **3,388 ms** | **-80.1% (5.03x faster)** |
| **Median Latency** | 21,481 ms | 21,148 ms | **2,215 ms** | **-89.7% (9.70x faster)** |
| **P95 Latency** | 28,336 ms | 29,145 ms | **7,869 ms** | **-72.2%** |
| **Max Latency** | 36,745 ms | 36,428 ms | **9,047 ms** | -27,698 ms |
| **Avg Citations / Non-Trap** | 1.58 (max 3) | 1.50 (max 4) | 2.03 (max 7) | +0.45 |

### Category Breakdown

| Category | Run #1 | Run #2 | Run #3 |
| :--- | :---: | :---: | :---: |
| `easy` (20) | 20/20 (100%) | 19/20 (95%) | **20/20 (100%)** |
| `needs two pages` (10) | 6/10 (60%, Facts 8/10) | 4/10 (40%, Facts 7/10) | **7/10 (70%, Facts 10/10)** |
| `tricky wording` (10) | 10/10 (100%) | 9/10 (90%) | 9/10 (90%) |
| `trap` (10) | 10/10 (100%) | 10/10 (100%) | **10/10 (100%)** |

## What the Benchmark Actually Found

1. **Expanding `top_k` alone caused a regression (`92% → 84%`):** Diagnostics showed expected pages were already ranked #1–#2 for `Q26`, `Q28`, and `Q30` (and #4/#6 for `Q29`). Increasing `demo_top_k` from `5` to `8` without fixing the generation layer left all four original failures unchanged and triggered new variance refusals (`Q16`, `Q37`).
2. **Root causes were in generation and model routing:** The previous primary model repeatedly timed out (HTTP `503`), pushing latency to `17s` average while falling back to a faster model. Combined with unpinned temperature and an overly conservative refusal rule, valid two-page synthesis questions were refused even when both target pages were supplied.
3. **Synthesis-aware prompting + `temperature=0` + fast-first routing fixed both reliability and speed:** In Run #3, cross-page factual accuracy reached **10/10 (100%)**, overall factual accuracy climbed to **49/50 (98.0%)**, trap refusal stayed **10/10 (100%)**, and median latency dropped **9.70x** (`21,481 ms → 2,215 ms`).
4. **Honest trade-off — citation precision vs. recall:** Allowing cross-page synthesis raised average citations per non-trap answer from `1.58` to `2.03` (max `7` on `Q29`), which reduced exact page match from `66.0%` to `54.0%`. All three multi-page misses in Run #3 (`Q25`, `Q28`, `Q30`) were factually correct `wrong_page` misses; `Q34` was the sole false refusal.

## Evaluation Pipeline & Tech Stack

- **Backend & Grader:** Python, FastAPI, Pydantic v2, HTTPX (retry/backoff for HTTP `429`/`500`/`502`/`503`/`504`)
- **Judge Design:** Structured JSON verdict schema (`passed`, `failure_category`, `reason`) separating factual accuracy from page-citation matching; `temperature=0.0` for repeatable scoring
- **Frontend Dashboard:** React (Vite), Vanilla CSS, run history and failure breakdown views
- **Key Files:**
  - `api/evaluator.py` — live RAG caller, citation parser, retry helper, and structured judge grader
  - `scripts/import_csv.py` — validates and converts `data/questions.csv` to `data/evals.json`
  - `scripts/run_eval.py` — CLI runner executing the 50-question suite and appending to `data/eval-history.json`
  - `data/eval-history.json` — full recorded logs for Run #1, Run #2, and Run #3

## Running Locally

```bash
# Python environment
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# Configure API key in .env
# GEMINI_API_KEY=your_api_key_here

# Rebuild evals.json from CSV
python scripts/import_csv.py

# Run the live 50-question suite (appends to data/eval-history.json)
python scripts/run_eval.py --label "My Eval Run" --config "describe single change" --delay 4.0

# Start frontend dashboard
npm install
npm run dev
```

## Known Limitations & Next Improvements

- **Over-citation on synthesis questions:** Prompting the model to cite only the minimal supporting pages (rather than all loosely related excerpts) should recover exact page match without sacrificing recall.
- **Single residual false refusal (`Q34`):** Indirectly worded conceptual prompts occasionally trigger a cautious refusal and warrant targeted paraphrase tests.
- **Live API variance:** Results reflect a live production endpoint; future runs can report 3-trial majority pass rates to separate deterministic gains from API jitter.