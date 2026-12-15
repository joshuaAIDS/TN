"""Telugu script -> English letters, and a sound-alike key for matching place and owner names."""
import re

from services.tamil import match_key as _latin_match_key

VOWELS = {
    "అ": "a", "ఆ": "aa", "ఇ": "i", "ఈ": "ee", "ఉ": "u", "ఊ": "oo", "ఋ": "ru", "ౠ": "roo",
    "ఎ": "e", "ఏ": "e", "ఐ": "ai", "ఒ": "o", "ఓ": "o", "ఔ": "au",
}
CONSONANTS = {
    "క": "k", "ఖ": "kh", "గ": "g", "ఘ": "gh", "ఙ": "ng",
    "చ": "ch", "ఛ": "ch", "జ": "j", "ఝ": "jh", "ఞ": "nj",
    "ట": "t", "ఠ": "th", "డ": "d", "ఢ": "dh", "ణ": "n",
    "త": "th", "థ": "th", "ద": "d", "ధ": "dh", "న": "n",
    "ప": "p", "ఫ": "ph", "బ": "b", "భ": "bh", "మ": "m",
    "య": "y", "ర": "r", "ఱ": "r", "ల": "l", "ళ": "l",
    "వ": "v", "శ": "sh", "ష": "sh", "స": "s", "హ": "h",
}
SIGNS = {
    "ా": "aa", "ి": "i", "ీ": "ee", "ు": "u", "ూ": "oo", "ృ": "ru", "ౄ": "roo",
    "ె": "e", "ే": "e", "ై": "ai", "ొ": "o", "ో": "o", "ౌ": "au",
}
VIRAMA = "్"
ANUSVARA = "ం"
VISARGA = "ః"
TELUGU_RE = re.compile(r"[\u0C00-\u0C7F]")


def has_telugu(s: str) -> bool:
    return bool(TELUGU_RE.search(s or ""))


def to_latin(s: str) -> str:
    """రామస్వామి -> raamaswaami; non-Telugu text is preserved."""
    out, i, s = [], 0, s or ""
    while i < len(s):
        ch = s[i]
        if ch in CONSONANTS:
            base = CONSONANTS[ch]
            nxt = s[i + 1] if i + 1 < len(s) else ""
            if nxt == VIRAMA:
                out.append(base)
                i += 2
                continue
            if nxt in SIGNS:
                out.append(base + SIGNS[nxt])
                i += 2
                continue
            out.append(base + "a")
            i += 1
            continue
        if ch in VOWELS:
            out.append(VOWELS[ch])
        elif ch in SIGNS or ch == VIRAMA:
            pass
        elif ch == ANUSVARA:
            out.append("m")
        elif ch == VISARGA:
            out.append("h")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def match_key(s: str) -> str:
    return _latin_match_key(to_latin(s) if has_telugu(s) else (s or ""))
