"""model_for: model name for a provider (env override, else default)."""
import os

from .ai_config import DEFAULT_MODELS


def model_for(provider: str) -> str:
    env = {"claude": "CLAUDE_MODEL", "gemini": "GEMINI_MODEL", "groq": "GROQ_MODEL"}[provider]
    return os.environ.get(env, "").strip() or DEFAULT_MODELS[provider]
