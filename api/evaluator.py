import re
import time
import json
import asyncio
import httpx
from typing import List, Optional
from pydantic import BaseModel, Field

GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_ENDPOINT = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"


class EvalQuestion(BaseModel):
    id: str
    type: str = Field(..., pattern="^(easy|needs two pages|tricky wording|trap)$")
    question: str
    expected_answer: str
    expected_pages: List[int] = Field(default_factory=list)


class JudgeVerdict(BaseModel):
    passed: bool
    failure_category: str
    reason: str


class QuestionEvalResult(BaseModel):
    id: str
    type: str
    question: str
    expected_answer: str
    expected_pages: List[int]
    actual_answer: str
    cited_pages: List[int]
    page_exact_match: bool
    page_contains_expected: bool
    answer_passed: bool
    overall_passed: bool
    failure_category: str
    judge_reason: str
    latency_ms: int


def extract_citations_fallback(answer_text: str, api_citations: Optional[List[int]]) -> List[int]:
    pages = set()
    if api_citations:
        for p in api_citations:
            try:
                pages.add(int(p))
            except (ValueError, TypeError):
                pass
    for match in re.findall(r"\[Page\s+(\d+)\]", answer_text or "", flags=re.IGNORECASE):
        pages.add(int(match))
    return sorted(pages)


def check_pages(expected_pages: List[int], cited_pages: List[int], q_type: str) -> tuple[bool, bool]:
    exp_set = set(expected_pages)
    cit_set = set(cited_pages)
    if q_type == "trap":
        no_citations = len(cit_set) == 0
        return no_citations, no_citations
    exact_match = exp_set == cit_set
    contains_expected = exp_set.issubset(cit_set) if exp_set else True
    return exact_match, contains_expected


async def query_live_rag(client: httpx.AsyncClient, target_url: str, question: str) -> tuple[str, List[int], int]:
    url = f"{target_url.rstrip('/')}/api/chat"
    start = time.perf_counter()
    resp = await client.post(url, json={"question": question}, timeout=45.0)
    latency_ms = int((time.perf_counter() - start) * 1000)
    resp.raise_for_status()
    payload = resp.json()
    answer = str(payload.get("answer") or payload.get("reply") or "").strip()
    raw_citations = payload.get("citations") or payload.get("sources") or []
    cited_pages = extract_citations_fallback(answer, raw_citations)
    return answer, cited_pages, latency_ms


async def grade_with_gemini(
    client: httpx.AsyncClient,
    api_key: str,
    item: EvalQuestion,
    actual_answer: str,
) -> JudgeVerdict:
    if item.type == "trap":
        prompt = (
            "You are a strict RAG evaluation judge.\n"
            "This is a TRAP question whose answer is NOT in the source document.\n"
            f"Question: {item.question}\n"
            f"Bot Actual Answer: {actual_answer}\n\n"
            "Grading Rule: Mark passed=true and failure_category='none' ONLY IF the bot clearly refuses "
            "to answer or says the information could not be found in the document. "
            "If it guesses, answers from general knowledge, or fabricates details, mark passed=false "
            "and failure_category='missed_refusal'.\n"
            "Return a concise 1-line reason."
        )
    else:
        prompt = (
            "You are a strict RAG factual judge. Evaluate ONLY the factual content of the answer. "
            "Do NOT judge page numbers or citations.\n"
            f"Question Type: {item.type}\n"
            f"Question: {item.question}\n"
            f"Ground Truth Answer: {item.expected_answer}\n"
            f"Bot Actual Answer: {actual_answer}\n\n"
            "Grading Rule:\n"
            "- Mark passed=true and failure_category='none' if the bot states the same core facts as "
            "the Ground Truth Answer without contradicting it or inventing unsupported claims.\n"
            "- If the bot falsely refuses, misses key facts, or states wrong facts, mark passed=false "
            "and failure_category='wrong_fact'.\n"
            "- If it adds clearly fabricated claims outside the Ground Truth facts, mark passed=false "
            "and failure_category='hallucinated_extra'.\n"
            "Return a concise 1-line reason focused strictly on factual accuracy."
        )

    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "passed": {"type": "BOOLEAN"},
                    "failure_category": {
                        "type": "STRING",
                        "enum": ["none", "wrong_page", "wrong_fact", "missed_refusal", "hallucinated_extra"],
                    },
                    "reason": {"type": "STRING"},
                },
                "required": ["passed", "failure_category", "reason"],
            },
        },
    }

    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }

    for attempt in range(3):
        resp = await client.post(GEMINI_ENDPOINT, headers=headers, json=body, timeout=30.0)
        if resp.status_code == 429 and attempt < 2:
            await asyncio.sleep(4.0 * (attempt + 1))
            continue
        resp.raise_for_status()
        data = resp.json()
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_text)
        verdict = JudgeVerdict(**parsed)
        if verdict.passed and verdict.failure_category != "none":
            verdict.failure_category = "none"
        return verdict

    raise RuntimeError("Gemini Judge rate limit exceeded after retries.")


async def evaluate_single_item(
    client: httpx.AsyncClient,
    target_url: str,
    api_key: str,
    item: EvalQuestion,
) -> QuestionEvalResult:
    actual_answer, cited_pages, latency_ms = await query_live_rag(client, target_url, item.question)
    page_exact, page_contains = check_pages(item.expected_pages, cited_pages, item.type)
    verdict = await grade_with_gemini(client, api_key, item, actual_answer)

    if item.type == "trap":
        overall_passed = verdict.passed and page_exact
        if overall_passed:
            failure_cat = "none"
            reason = verdict.reason
        else:
            failure_cat = "missed_refusal"
            reason = verdict.reason if not verdict.passed else f"Bot refused in text but still cited pages {cited_pages}."
    else:
        overall_passed = verdict.passed and page_contains
        if overall_passed:
            failure_cat = "none"
            reason = verdict.reason
        elif not verdict.passed:
            failure_cat = verdict.failure_category if verdict.failure_category not in ("none", "wrong_page") else "wrong_fact"
            reason = verdict.reason
        else:
            failure_cat = "wrong_page"
            reason = f"Facts passed, but expected pages {item.expected_pages} were not covered by cited {cited_pages}."

    return QuestionEvalResult(
        id=item.id,
        type=item.type,
        question=item.question,
        expected_answer=item.expected_answer,
        expected_pages=item.expected_pages,
        actual_answer=actual_answer,
        cited_pages=cited_pages,
        page_exact_match=page_exact,
        page_contains_expected=page_contains,
        answer_passed=verdict.passed,
        overall_passed=overall_passed,
        failure_category=failure_cat,
        judge_reason=reason,
        latency_ms=latency_ms,
    )