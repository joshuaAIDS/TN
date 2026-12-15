"""claude_generate: Claude Messages API call."""
import base64

from core.errors import FetchError

from .model_for import model_for
from .post import _post


def claude_generate(text: str, key: str, attachment: tuple[bytes, str] | None = None,
                    temperature: float = 0, max_tokens: int = 8000) -> tuple[str, str]:
    """Returns (reply text, model); attachment is (bytes, mime) of a PDF or image. Overloaded -> FetchError(503)."""
    content = []
    if attachment:
        raw, mime = attachment
        block = "document" if mime == "application/pdf" else "image"
        content.append({"type": block, "source": {"type": "base64", "media_type": mime,
                                                   "data": base64.b64encode(raw).decode()}})
    content.append({"type": "text", "text": text})
    model = model_for("claude")
    try:
        # temperature is not sent: newer Claude models reject it.
        resp = _post("https://api.anthropic.com/v1/messages",
                     {"model": model, "max_tokens": max_tokens,
                      "messages": [{"role": "user", "content": content}]},
                     {"x-api-key": key, "anthropic-version": "2023-06-01"}, tries=2)
    except FetchError as e:
        if "(529)" in str(e):
            raise FetchError("Claude is overloaded (529).", 503)
        raise
    reply = "".join(b.get("text", "") for b in resp.get("content", []) if b.get("type") == "text")
    return reply, model
