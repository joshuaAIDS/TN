"""Find loans (mortgages) in a TNREGINET EC PDF and whether each was released."""
from .pdf_text import pdf_text
from .words import ALL_WORDS, CLOSE_WORDS, LOAN_WORDS, OTHER_WORDS
from .classify import classify
from .patterns import (
    AMOUNT_RE, CONSID_RE, DATE_RE, DOC_RE, NOT_A_ROW_RE, PREV_RE, SHORT_DOC_RE,
)
from .read_with_rules import _refs_from_prev_label, _short_year, read_with_rules
from .ai_prompt import AI_PROMPT
from .post import _post
from .json_from import _json_from, entries_from, json_object
from .ai_config import DEFAULT_MODELS, PROVIDER_KEYS, PROVIDER_NAMES
from .model_for import model_for
from .ai_order import ai_order, first_reply
from .method_label import method_label
from .gemini_generate import gemini_generate, gemini_models
from .read_with_gemini import read_with_gemini
from .claude_generate import claude_generate
from .groq_generate import groq_generate
from .read_with_claude import read_with_claude
from .read_with_groq import read_with_groq
from .find_loans import _norm_doc, _when, find_loans
from .analyse import analyse

__all__ = [
    "pdf_text", "ALL_WORDS", "CLOSE_WORDS", "LOAN_WORDS", "OTHER_WORDS", "classify", "AMOUNT_RE", "CONSID_RE",
    "DATE_RE", "DOC_RE", "NOT_A_ROW_RE", "PREV_RE", "SHORT_DOC_RE", "_refs_from_prev_label", "_short_year",
    "read_with_rules", "AI_PROMPT", "_post", "_json_from", "entries_from", "json_object", "DEFAULT_MODELS",
    "PROVIDER_KEYS", "PROVIDER_NAMES", "model_for", "ai_order", "first_reply", "method_label", "gemini_generate",
    "gemini_models", "read_with_gemini", "claude_generate", "groq_generate", "read_with_claude", "read_with_groq",
    "_norm_doc", "_when", "find_loans", "analyse",
]
