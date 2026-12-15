"""Scores an eCourts party name against a party of the land record (Patta owner, EC executant or claimant).

Tamil Nadu names are usually written "R. Ramasamy" or "Ramasamy S/o Rajendran": the initial is the
father's (or husband's) name. Court lists and land records spell the same person differently, and
the portal's party search matches any part of the text, so most hits are other people. Every hit is
kept and labelled; none is dropped.

Levels: "high" (same name, father's name or initial agrees), "medium" (same name, nothing to compare
the father against), "low" (possible namesake: father or initial differs, or only part of the name
matches), "none" (a different name).
"""
import re
from dataclasses import dataclass

from services.tamil import has_tamil, match_key, to_latin
from services.telugu import has_telugu, to_latin as te_to_latin

LEVELS = ("none", "low", "medium", "high")

_RELATION_RE = re.compile(
    r"\b[sdwhc]\s*/\s*o\b|\b(?:son|daughter|wife|husband)\s+of\b|\brep(?:resented)?\s+by\b|\bguardian\b", re.I)
_NOISE = {"mr", "mrs", "ms", "smt", "sri", "shri", "thiru", "thirumathi", "tmt", "selvi", "dr", "late",
          "minor", "and", "others", "other", "ors", "anr", "lrs", "lr", "deceased", "died", "alias", "the"}
_PEOPLE_SPLIT_RE = re.compile(r"\s+and\s+|[;&\n]|\b\d+\s*[.)]\s*", re.I)


@dataclass(frozen=True)
class Person:
    names: tuple                  # sound-alike keys of the words of the person's own name
    initials: tuple = ()          # single letters written with the name (the father's initial)
    father: tuple = ()            # sound-alike keys of the father's / husband's name
    father_initials: tuple = ()   # first letters of the father's name as written


def _latin(text: str) -> str:
    if has_tamil(text):
        return to_latin(text)
    if has_telugu(text):
        return te_to_latin(text)
    return text or ""


def _key(word: str) -> str:
    # "Ramaswamy" and "Ramasamy" are the same name.
    return match_key(word).replace("sw", "s")


def _split_relation(text: str) -> tuple:
    """'Ramasamy S/o Rajendran' -> ('Ramasamy ', ' Rajendran')."""
    parts = _RELATION_RE.split(_latin(text), maxsplit=1)
    return parts[0], parts[1] if len(parts) > 1 else ""


def _plain_words(text: str) -> list:
    return [w.lower() for w in re.split(r"[^A-Za-z]+", text or "") if w and w.lower() not in _NOISE]


def _words(text: str) -> tuple:
    """(name keys, initials) of a piece of text."""
    words = _plain_words(text)
    return tuple(k for w in words if len(w) > 1 and (k := _key(w))), tuple(w for w in words if len(w) == 1)


def parse_person(text: str, father: str = "") -> Person:
    """'R. Ramasamy S/o Rajendran' -> names (ramasami), initials (r), father (rasintran), father_initials (r).
    `father` is used when the text itself names no father (a separate Father/Husband field)."""
    own, relation = _split_relation(text)
    names, initials = _words(own)
    relation = relation or _split_relation(father)[0]
    father_names, father_letters = _words(relation)
    firsts = tuple(w[0] for w in _plain_words(relation) if len(w) > 1)
    return Person(names=names, initials=initials, father=father_names, father_initials=firsts + father_letters)


def split_people(side: str) -> list:
    """'1. Ramasamy 2. Muthu and 3 others' -> ['Ramasamy', 'Muthu']."""
    parts = (p.strip() for p in _PEOPLE_SPLIT_RE.split(side or ""))
    return [p for p in parts if _words(_split_relation(p)[0])[0]]


def score_party(want: Person, got: Person) -> dict:
    """How likely `got` (a name in the court list) is `want` (a party of the land record)."""
    name = _name_match(want.names, got.names)
    if name == "none":
        return {"level": "none", "reason": "Different name; the portal matches part of the text"}
    father = _father_evidence(want, got)
    if father == "conflict":
        return {"level": "low", "reason": "Same name, different father's name or initial: possible namesake"}
    if name == "full" and father == "agree":
        return {"level": "high", "reason": "Same name and father's name or initial"}
    if name == "full":
        return {"level": "medium", "reason": "Same name; no father's name or initial to compare"}
    if father == "agree":
        return {"level": "medium", "reason": "Part of the name and the father's name or initial match"}
    return {"level": "low", "reason": "Only part of the name matches: possible namesake"}


def _name_match(want: tuple, got: tuple) -> str:
    if not want or not got:
        return "none"
    a, b = set(want), set(got)
    if a == b or "".join(want) == "".join(got):
        return "full"
    shared = a & b
    if shared and (a <= b or b <= a) and max(map(len, shared)) >= 4:
        return "partial"
    return "none"


def _father_evidence(want: Person, got: Person) -> str:
    """'agree', 'conflict' or 'unknown'. An initial stands for the father's name."""
    if want.father and got.father:
        return "agree" if set(want.father) & set(got.father) else "conflict"
    want_letters = set(want.initials) | set(want.father_initials)
    got_letters = set(got.initials) | set(got.father_initials)
    if want_letters and got_letters:
        return "agree" if want_letters & got_letters else "conflict"
    return "unknown"


def best_match(parties: list, petitioner: str, respondent: str) -> dict:
    """The strongest match of any land-record party against anyone named on either side of a case.
    parties: [{"name": ..., "father": ..., "source": ...}]."""
    wanted = [(p, parse_person(p.get("name", ""), p.get("father") or "")) for p in parties]
    best = {"level": "none", "reason": "No party of the land record is named", "party": "", "source": "",
            "side": "", "named": ""}
    for side, text in (("petitioner", petitioner), ("respondent", respondent)):
        for person_text in split_people(text):
            got = parse_person(person_text)
            for party, want in wanted:
                hit = score_party(want, got)
                if LEVELS.index(hit["level"]) > LEVELS.index(best["level"]):
                    best = {**hit, "party": party.get("name", ""), "source": party.get("source", ""),
                            "side": side, "named": person_text}
    return best


def search_term(name: str) -> str:
    """The word to type into the portal's party box: the longest word of the person's own name. The
    portal matches part of the stored text and stores initials with dots, so 'R Ramasamy' would miss
    'R.RAMASAMY'. A Tamil name gets its common English spelling without the last vowel
    (ராமசாமி -> 'Ramasam', which finds RAMASAMY and RAMASAMI)."""
    own = _split_relation(name)[0]
    words = [w for w in _plain_words(own) if len(w) >= 3]
    if not words:
        return ""
    word = max(words, key=len)
    if has_tamil(name):
        word = _english_spelling(word)
        word = word.rstrip("aeiou") if len(word) > 5 else word
    return word.capitalize()


def _english_spelling(latin: str) -> str:
    # to_latin writes ச as "ch"; names spell a single ச "s" (Ramasamy) and a doubled one "ch" (Pichai).
    for a, b in (("chch", "\0"), ("ch", "s"), ("\0", "ch"), ("aa", "a"), ("ee", "i"), ("oo", "u")):
        latin = latin.replace(a, b)
    return latin
