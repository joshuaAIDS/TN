"""Written summary for the land report.

The map sends only facts it has already worked out (survey, area, loan counts, road-widening result, which checks
ran); no owner names. The AI turns them into the summary, the items to confirm and next steps. Without an AI key,
or when the AI fails, the map uses its own wording.
"""
import json

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from core.errors import FetchError, to_http_exception
from services import ec_loans

router = APIRouter(prefix="/api/report", tags=["report"])

PROMPT = """You write the summary section of a land due-diligence report for a plot in Tamil Nadu, India.
The reader is a land buyer and their family. Write as a careful property professional would.

Rules:
- Use ONLY the facts below. Do not invent records, names, numbers or legal conclusions.
- The verdict and every check status in "verdict" and "checks" are fixed. Restate them; never soften or contradict them.
  While any check is "adverse" or the verdict is not "No blocking issue found in the records checked", do not write
  "clear title", "no issues", "no blocking issue", "safe", "low risk" or "good to buy".
- A check with status "not_checked", and everything in "not_checked_by_this_tool", was not checked. Say so plainly
  and never describe it as clear.
- Road widening comes from a corridor model. Do not mention acquisition notices unless the facts list one.
- Plain English, short sentences, Indian terms (patta, EC, SRO, survey number, VAO, Tahsildar). Name the record
  each point comes from and the office to approach. No filler, no exclamation marks, no emojis, and do not mention
  that the text was generated.

Reply with JSON only:
{"headline": "the verdict label from the facts, unchanged",
 "summary": "one paragraph, 4-7 sentences: what the plot is, what the EC shows (period, documents, loans and whether released), the main issues found, what was not checked",
 "to_confirm": [{"title": "short title", "detail": "1-2 sentences", "source": "the record this comes from"}],
 "next_steps": ["one concrete action naming the office, e.g. the Sub-Registrar office or the Tahsildar", "..."]}
Give 2-5 to_confirm items and 3-6 next_steps.

FACTS:
"""
MAX_FACT_CHARS = 20000


class SummaryRequest(BaseModel):
    facts: dict


def _ask(prov: str, text: str, key: str) -> tuple[str, str]:
    if prov == "claude":
        return ec_loans.claude_generate(text, key, temperature=0.2, max_tokens=2500)
    if prov == "gemini":
        return ec_loans.gemini_generate([{"text": text}], key, temperature=0.2)
    return ec_loans.groq_generate(text, key, temperature=0.2, max_tokens=2000, tries=2)


def _shape(out: dict, written_by: str) -> dict:
    return {
        "headline": str(out.get("headline", ""))[:120],
        "summary": str(out.get("summary", ""))[:3000],
        "to_confirm": [{k: str(i.get(k, ""))[:400] for k in ("title", "detail", "source")}
                       for i in (out.get("to_confirm") or []) if isinstance(i, dict)][:6],
        "next_steps": [str(s)[:300] for s in (out.get("next_steps") or [])][:8],
        "written_by": written_by,
    }


def _write(facts: dict) -> dict:
    text = PROMPT + json.dumps(facts, ensure_ascii=False, indent=1)[:MAX_FACT_CHARS]
    raw, model, prov, errors = ec_loans.first_reply(lambda p, key: _ask(p, text, key))
    if not raw:
        if errors:
            raise FetchError("The AI provider is busy: " + "; ".join(errors)[:200], 503)
        raise FetchError("No AI key (ANTHROPIC_API_KEY, GEMINI_API_KEY or GROQ_API_KEY) is set for the fetcher.", 503)
    return _shape(ec_loans.json_object(raw), f"{ec_loans.PROVIDER_NAMES[prov]} ({model})")


@router.post("/summary")
async def summary(payload: SummaryRequest):
    try:
        return await run_in_threadpool(_write, payload.facts)
    except FetchError as e:
        raise to_http_exception(e)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"The AI summary failed: {e}")
