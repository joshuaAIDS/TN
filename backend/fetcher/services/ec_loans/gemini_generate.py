"""gemini_generate: ask Gemini, trying the next model when one is overloaded."""
from core.errors import FetchError

from .model_for import model_for
from .post import _post

FALLBACK_MODELS = ("gemini-3.5-flash-lite", "gemini-3.8-flash")


def gemini_models() -> list[str]:
    """The configured model first, then fallbacks for when it is overloaded."""
    return [m for m in dict.fromkeys([model_for("gemini"), *FALLBACK_MODELS]) if m]


def gemini_generate(parts: list, key: str, temperature: float = 0) -> tuple[str, str]:
    """Returns (reply text, model used); FetchError(503) when every model is busy."""
    models = gemini_models()
    for model in models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            resp = _post(url, {"contents": [{"parts": parts}],
                               "generationConfig": {"responseMimeType": "application/json", "temperature": temperature}},
                         {"x-goog-api-key": key}, tries=2)
        except FetchError as e:
            if e.status_code == 503:
                print(f"[ai] {model} is busy, trying the next model", flush=True)
                continue
            raise
        out = (resp.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
        return "".join(p.get("text", "") for p in out), model
    raise FetchError(f"Every Gemini model is busy ({', '.join(models)}). Try again in a minute.", 503)
