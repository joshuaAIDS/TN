"""read_with_claude: read EC text with Claude."""
from .ai_prompt import AI_PROMPT
from .claude_generate import claude_generate
from .json_from import _json_from


def read_with_claude(text: str, key: str) -> tuple[list[dict], str]:
    reply, model = claude_generate(AI_PROMPT + text[:150000], key)
    return _json_from(reply), model
