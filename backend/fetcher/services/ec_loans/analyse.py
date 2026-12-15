"""analyse: read an EC PDF and report its loans."""
import os

from core.errors import FetchError

from .ai_config import PROVIDER_NAMES
from .ai_order import first_reply
from .find_loans import find_loans
from .method_label import method_label
from .pdf_text import pdf_text
from .read_with_claude import read_with_claude
from .read_with_gemini import read_with_gemini
from .read_with_groq import read_with_groq
from .read_with_rules import read_with_rules

READERS = {"claude": read_with_claude, "gemini": read_with_gemini, "groq": read_with_groq}
NO_KEY_NOTE = ("EC_USE_AI is on but no AI key is set (ANTHROPIC_API_KEY / GEMINI_API_KEY / GROQ_API_KEY); "
               "used rules.")


def use_ai() -> bool:
    return os.environ.get("EC_USE_AI", "false").strip().lower() in ("1", "true", "yes")


def _read_with_ai(text: str) -> tuple[list[dict] | None, str, str]:
    """(entries or None, method, note) from the first AI reader that succeeds."""
    entries, model, prov, errors = first_reply(lambda p, key: READERS[p](text, key))
    if entries is not None:
        print(f"[ec-loans] read by {PROVIDER_NAMES[prov]} ({model})", flush=True)
        return entries, method_label(prov, model), ""
    note = (f"AI unavailable ({'; '.join(errors)[:200]}); read by rules instead, so names were not read."
            if errors else NO_KEY_NOTE)
    print(f"[ec-loans] {note}", flush=True)
    return None, "rules", note


def analyse(pdf_path: str) -> dict:
    """Loans in an EC PDF and whether each was released; read by AI when EC_USE_AI is on, else by rules."""
    if not os.path.exists(pdf_path):
        raise FetchError("The EC PDF is no longer available (fetched files are deleted after a while). "
                         "Fetch the EC again.", 404)
    text = pdf_text(pdf_path)
    if len(text.strip()) < 50:
        raise FetchError("This EC PDF has no readable text (it is a scanned image).", 422)

    entries, method, note = _read_with_ai(text) if use_ai() else (None, "rules", "")
    if entries is None:
        entries = read_with_rules(text)
    out = find_loans(entries)
    out.update(method=method, note=note, text_chars=len(text))
    print(f"[ec-loans] {method}: {len(entries)} documents, {out['open_loans']} open loan(s)", flush=True)
    return out
