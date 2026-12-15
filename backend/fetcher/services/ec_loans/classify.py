"""classify: what kind of document a 'nature of document' string means."""
from .words import CLOSE_WORDS, LOAN_WORDS, OTHER_WORDS


def classify(nature: str) -> str:
    """'loan', 'loan closed', another document kind, or 'other' for a nature-of-document text."""
    n = (nature or "").lower()
    if any(w in n for w in CLOSE_WORDS):
        return "loan closed"          # check before LOAN_WORDS: "mortgage receipt"
    if any(w in n for w in LOAN_WORDS):
        return "loan"
    for kind, words in OTHER_WORDS.items():
        if any(w in n for w in words):
            return kind
    return "other"
