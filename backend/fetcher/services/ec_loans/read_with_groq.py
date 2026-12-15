"""read_with_groq: read EC text with Groq."""
from .ai_prompt import AI_PROMPT
from .groq_generate import groq_generate
from .json_from import _json_from
from .model_for import model_for

PIECE_CHARS = 5000          # the free plan allows about 8K tokens a minute
OVERLAP_CHARS = 300


def read_with_groq(text: str, key: str) -> tuple[list[dict], str]:
    pieces = [text[i:i + PIECE_CHARS + OVERLAP_CHARS] for i in range(0, max(len(text), 1), PIECE_CHARS)]
    uniq: dict[str, dict] = {}
    for n, piece in enumerate(pieces, 1):
        print(f"[ec-loans] Groq piece {n}/{len(pieces)}", flush=True)
        reply, _ = groq_generate(AI_PROMPT + piece, key)
        for e in _json_from(reply):
            uniq.setdefault(e["doc_no"].replace(" ", ""), e)
    return list(uniq.values()), model_for("groq")
