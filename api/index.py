import os
import json
import time
from pathlib import Path
from typing import List, Dict
from collections import defaultdict
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv

from api.evaluator import EvalQuestion, evaluate_single_item

load_dotenv()

app = FastAPI(title="CiteBench Evaluation API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"

# Per-IP sliding window rate limiter: max 6 live spot-checks per 10 minutes
RATE_LIMIT_MAX = 6
RATE_LIMIT_WINDOW_SEC = 600
ip_request_log: Dict[str, List[float]] = defaultdict(list)


def enforce_rate_limit(request: Request):
    forwarded = request.headers.get("x-forwarded-for")
    client_ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    now = time.time()
    recent = [ts for ts in ip_request_log[client_ip] if now - ts < RATE_LIMIT_WINDOW_SEC]
    if len(recent) >= RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=429,
            detail="Rate limit reached (max 6 live evaluations per 10 minutes). Please try again shortly.",
        )
    recent.append(now)
    ip_request_log[client_ip] = recent


class SpotCheckRequest(BaseModel):
    type: str = Field(default="easy", pattern="^(easy|needs two pages|tricky wording|trap)$")
    question: str = Field(..., min_length=5, max_length=400)
    expected_answer: str = Field(..., min_length=3, max_length=600)
    expected_pages: List[int] = Field(default_factory=list)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "target_rag_url": os.getenv("TARGET_RAG_URL", "https://docucite-rag-kappa.vercel.app"),
    }


@app.get("/api/overview")
def get_overview():
    evals_path = DATA_DIR / "evals.json"
    history_path = DATA_DIR / "eval-history.json"

    questions = json.loads(evals_path.read_text(encoding="utf-8")) if evals_path.exists() else []
    history = json.loads(history_path.read_text(encoding="utf-8")) if history_path.exists() else []

    return {
        "target_url": os.getenv("TARGET_RAG_URL", "https://docucite-rag-kappa.vercel.app"),
        "dataset_count": len(questions),
        "questions": questions,
        "runs": history,
    }


@app.post("/api/spot-check")
async def run_spot_check(payload: SpotCheckRequest, request: Request):
    enforce_rate_limit(request)

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_google_ai_studio_api_key_here":
        raise HTTPException(status_code=500, detail="Server GEMINI_API_KEY is not configured.")

    target_url = os.getenv("TARGET_RAG_URL", "https://docucite-rag-kappa.vercel.app")
    eval_item = EvalQuestion(
        id="SPOT",
        type=payload.type,
        question=payload.question,
        expected_answer=payload.expected_answer,
        expected_pages=payload.expected_pages,
    )

    try:
        async with httpx.AsyncClient() as client:
            result = await evaluate_single_item(client, target_url, api_key, eval_item)
        return result.model_dump()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"Upstream RAG or Judge HTTP error: {exc.response.status_code}")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Spot-check failed: {str(exc)}")