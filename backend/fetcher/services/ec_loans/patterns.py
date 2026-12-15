"""Regexes used to read EC rows."""
import re


DOC_RE = re.compile(r"(?<![\d/])(\d{1,6})\s*/\s*((?:19|20)\d{2})(?![\d/])")
DATE_RE = re.compile(r"\b(\d{1,2})[-/.](\d{1,2}|[A-Za-z]{3})[-/.]((?:19|20)\d{2})\b")
AMOUNT_RE = re.compile(r"(?:rs\.?|₹|ரூ\.?)\s*([\d,]+(?:\.\d+)?)", re.I)


SHORT_DOC_RE = re.compile(r"(?<![\d/])(\d{1,6})\s*/\s*(\d{2})(?![\d/])")
PREV_RE = re.compile(r"(?:முந்தைய ஆவண எண்|previous document(?: no\.?| number)?|prev\.? doc(?:ument)?)\s*[:\-]?\s*([0-9/,\s\-]{1,80})", re.I)
CONSID_RE = re.compile(r"(?:கைமாற்றுத் தொகை|consideration(?: value)?)\s*:?\s*(?:ரூ\.?|rs\.?|₹)?\s*([\d,]{3,})?", re.I)
# a document number is a reference (not a row) when it comes right after a "previous document" label,
# alone or in a comma-separated list: "முந்தைய ஆவண எண்: 1286/1932, 413/1933"
NOT_A_ROW_RE = re.compile(r"(?:முந்தைய ஆவண எண்|previous document(?: no\.?| number)?|prev\.? doc(?:ument)?)\s*[:\-]?\s*"
                          r"(?:\d{1,6}\s*/\s*\d{2,4}\s*,\s*)*$", re.I)
