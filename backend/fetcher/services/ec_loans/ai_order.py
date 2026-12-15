"""Which AI providers to use, in order, and running a call through them."""
import os
from typing import Any, Callable

from core.errors import FetchError

from .ai_config import PROVIDER_KEYS, PROVIDER_NAMES


def ai_order() -> list[str]:
    """Providers from AI_ORDER (default claude,gemini,groq) that have a key set."""
    order = [p.strip().lower() for p in os.environ.get("AI_ORDER", "claude,gemini,groq").split(",") if p.strip()]
    return [p for p in dict.fromkeys(order) if p in PROVIDER_KEYS and os.environ.get(PROVIDER_KEYS[p])]


def first_reply(call: Callable[[str, str], tuple[Any, str]], providers: list[str] | None = None
                ) -> tuple[Any, str, str, list[str]]:
    """(value, model, provider, errors) from the first provider whose call(provider, key) succeeds.

    value is None and provider is "" when none succeeded; errors names each provider that failed."""
    errors = []
    for prov in ai_order() if providers is None else providers:
        try:
            value, model = call(prov, os.environ[PROVIDER_KEYS[prov]])
            return value, model, prov, errors
        except FetchError as e:
            errors.append(f"{PROVIDER_NAMES[prov]}: {e}")
    return None, "", "", errors
