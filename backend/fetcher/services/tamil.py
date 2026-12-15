"""Tamil script -> English letters, and a sound-alike key for matching place names.

Patta / EC documents print village and district names in Tamil (துத்துக்குடி, திருவாரூர்),
while the TNREGINET / eservices lists we search are in English ("Thuthukudi", "Tiruvarur").
to_latin() gives a readable spelling; match_key() makes spellings that sound alike equal
(th/t, k/g, ch/s, oo/u, v/w, doubled letters ...), for both Tamil and English input.
"""
import re

VOWELS = {"அ": "a", "ஆ": "aa", "இ": "i", "ஈ": "ee", "உ": "u", "ஊ": "oo", "எ": "e", "ஏ": "e",
          "ஐ": "ai", "ஒ": "o", "ஓ": "o", "ஔ": "au"}
CONSONANTS = {"க": "k", "ங": "ng", "ச": "ch", "ஞ": "nj", "ட": "d", "ண": "n", "த": "th", "ந": "n",
              "ப": "p", "ம": "m", "ய": "y", "ர": "r", "ல": "l", "வ": "v", "ழ": "zh", "ள": "l",
              "ற": "r", "ன": "n", "ஜ": "j", "ஷ": "sh", "ஸ": "s", "ஹ": "h"}
SIGNS = {"ா": "aa", "ி": "i", "ீ": "ee", "ு": "u", "ூ": "oo", "ெ": "e", "ே": "e", "ை": "ai",
         "ொ": "o", "ோ": "o", "ௌ": "au"}
VIRAMA = "்"
TAMIL_RE = re.compile(r"[஀-௿]")


def has_tamil(s: str) -> bool:
    return bool(TAMIL_RE.search(s or ""))


def to_latin(s: str) -> str:
    """துத்துக்குடி -> thuththukkudi ; திருவாரூர் -> thiruvaaroor. Non-Tamil text is kept."""
    out, i, s = [], 0, s or ""
    while i < len(s):
        ch = s[i]
        if ch in CONSONANTS:
            base = CONSONANTS[ch]
            nxt = s[i + 1] if i + 1 < len(s) else ""
            if nxt == VIRAMA:
                out.append(base); i += 2; continue
            if nxt in SIGNS:
                out.append(base + SIGNS[nxt]); i += 2; continue
            out.append(base + "a"); i += 1; continue
        if ch in VOWELS:
            out.append(VOWELS[ch])
        elif ch in SIGNS or ch == VIRAMA:
            pass                      # stray sign
        elif ch == "ஃ":
            out.append("h")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def match_key(s: str) -> str:
    """Sound-alike key: 'Thoothukudi', 'Thuthukudi' and 'துத்துக்குடி' all give the same key."""
    s = to_latin(s) if has_tamil(s) else (s or "")
    s = re.sub(r"\(.*?\)", " ", s.lower())
    s = re.sub(r"[^a-z]", "", s)
    for a, b in (("zh", "l"), ("th", "t"), ("dh", "d"), ("sh", "s"), ("ch", "s"), ("ksh", "ks"),
                 ("oo", "u"), ("ee", "i"), ("aa", "a"), ("ou", "u"), ("ph", "p"), ("bh", "p"), ("gh", "k")):
        s = s.replace(a, b)
    s = s.translate(str.maketrans({"g": "k", "b": "p", "d": "t", "j": "s", "c": "k", "q": "k",
                                   "v": "w", "y": "i", "z": "s", "f": "p", "h": ""}))
    s = re.sub(r"(.)\1+", r"\1", s)
    s = re.sub(r"(?<=[^aeiou])a$", "", s)       # Pudukottai ~ Pudukottai(a)
    s = s.replace("o", "u").replace("e", "i")   # Tamil o/u and e/i are written inconsistently in English
    return s


# PDFs from TNREGINET (iText) store Tamil vowel signs in VISUAL order: the sign that is drawn
# before a consonant (ெ ே ை) comes first in the text: "அைடமானம்" instead of "அடைமானம்",
# "ெகாடு" instead of "கொடு". fix_order() puts them back in the normal (logical) order.
_CONS = "க-ஹ"
_TWO_PART = re.compile(rf"([ெே])([{_CONS}])ா")          # ெ + க + ா -> கொ ; ே + க + ா -> கோ
_TWO_PART_AU = re.compile(rf"ெ([{_CONS}])ள")            # ெ + க + ள -> கௌ
_PRE = re.compile(rf"([ெேை])([{_CONS}])")


def fix_order(s: str) -> str:
    if not s or not has_tamil(s):
        return s
    s = _TWO_PART.sub(lambda m: m.group(2) + ("ொ" if m.group(1) == "ெ" else "ோ"), s)
    s = _TWO_PART_AU.sub(lambda m: m.group(1) + "ௌ", s)
    return _PRE.sub(lambda m: m.group(2) + m.group(1), s)