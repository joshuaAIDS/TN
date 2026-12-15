"""read_with_gemini: read EC text with Gemini."""
from .ai_prompt import AI_PROMPT
from .gemini_generate import gemini_generate
from .json_from import _json_from


def read_with_gemini(text: str, key: str) -> tuple[list[dict], str]:
    reply, model = gemini_generate([{"text": AI_PROMPT + text[:120000]}], key)
    return _json_from(reply), model
