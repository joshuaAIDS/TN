"""groq_generate: Groq chat-completions call in JSON mode."""
from .model_for import model_for
from .post import _post

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


def groq_generate(text: str, key: str, temperature: float = 0, max_tokens: int = 3000,
                  tries: int = 4) -> tuple[str, str]:
    """Returns (reply text, model)."""
    model = model_for("groq")
    resp = _post(GROQ_URL, {"model": model, "temperature": temperature, "max_tokens": max_tokens,
                            "response_format": {"type": "json_object"},
                            "messages": [{"role": "user", "content": text}]},
                 {"Authorization": f"Bearer {key}"}, tries=tries)
    return resp["choices"][0]["message"]["content"], model
