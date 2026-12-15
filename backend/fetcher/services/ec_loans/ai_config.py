"""AI provider keys, display names and default models (all set in fetcher/.env)."""


PROVIDER_KEYS = {"claude": "ANTHROPIC_API_KEY", "gemini": "GEMINI_API_KEY", "groq": "GROQ_API_KEY"}
PROVIDER_NAMES = {"claude": "Claude", "gemini": "Gemini", "groq": "Groq"}
DEFAULT_MODELS = {"claude": "claude-sonnet-5-5", "gemini": "gemini-3.5-flash-lite", "groq": "openai/gpt-oss-120b"}
