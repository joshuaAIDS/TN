"""Document-type word lists (English and Tamil) used to classify and to read EC rows."""


LOAN_WORDS = [
    "deposit of title deed", "title deed", "memorandum of deposit", "equitable mortgage",
    "simple mortgage", "usufructuary mortgage", "english mortgage", "mortgage", "hypothecation",
    "அடமானம்", "அடைமானம்", "உரிமை ஆவணங்களின் ஒப்படைப்பு", "ஒப்படைப்பு", "ஈடு", "அடமான",
]
CLOSE_WORDS = [
    "mortgage receipt", "receipt", "release", "discharge", "reconveyance", "re-conveyance",
    "cancellation", "redemption", "satisfaction",
    "ரசீது", "விடுதலை", "விடுவிப்பு", "ரத்து",
]
OTHER_WORDS = {
    "sale": ["sale deed", "conveyance", "sale", "கிரயம்", "கிரைய", "விற்பனை", "உரிமை மாற்றம்"],
    "gift": ["gift", "settlement", "தானம்", "தான", "செட்டில்மெண்ட்"],
    "partition": ["partition", "பாகப்பிரிவினை"],
    "lease": ["lease", "குத்தகை"],
    "power of attorney": ["power of attorney", "power", "அதிகார"],
    "agreement": ["agreement", "ஒப்பந்தம்"],
    "will": ["will", "உயில்"],
}


ALL_WORDS = sorted(set(LOAN_WORDS + CLOSE_WORDS + [w for ws in OTHER_WORDS.values() for w in ws]),
                   key=len, reverse=True)
