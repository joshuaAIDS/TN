"""AI_PROMPT: instruction sent to the AI readers."""

AI_PROMPT = """You are reading the text of a Tamil Nadu Encumbrance Certificate (EC) from tnreginet.gov.in.
The text may be in English and/or Tamil, and table columns may be jumbled.
List EVERY registered document in it. Reply with JSON only, in this shape:
{"entries": [{"doc_no": "1234/2015", "date": "registration date as written",
  "nature": "nature of document exactly as written (e.g. Sale, Mortgage, Deposit of Title Deeds, Receipt, Release)",
  "executant": "name(s) of executant", "claimant": "name(s) of claimant (for a loan: the bank or lender)",
  "amount": "consideration / loan amount as written, digits only",
  "refers_to": ["document numbers this document mentions as previous/related documents"]}]}
Leave a field empty rather than guessing. Do not invent documents.

EC text:
"""
