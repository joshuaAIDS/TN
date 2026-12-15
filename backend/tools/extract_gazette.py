"""Turn a land-acquisition gazette PDF into rows for data/road_notifications.json.

Works for NH Act s.3A / 3D notices (egazette.gov.in) and TN Highways Act s.15 notices
(stationeryprinting.tn.gov.in). An AI model reads the schedule tables and returns
village + survey number + area rows; village names are then matched to the loaded map.

AI provider (picked automatically from whichever key is set, in this order):
  GEMINI_API_KEY      Google Gemini free tier – reads the PDF itself, INCLUDING SCANNED pages (no OCR needed).
                      Default model gemini-3.5-flash-lite, falls back to gemini-3.8-flash (set GEMINI_MODEL to change). Free-tier inputs may be used
                      by Google to improve its models – fine for public gazettes, not for EC/patta documents.
  GROQ_API_KEY        Groq free plan – text PDFs only (default openai/gpt-oss-120b; change with GROQ_MODEL)
  ANTHROPIC_API_KEY   Claude (reads the PDF directly, incl. scanned pages; paid)

Windows:
  Command Prompt:  set GEMINI_API_KEY=your-key        PowerShell:  $env:GEMINI_API_KEY="your-key"
  (or Groq: python -m pip install pypdf, then GROQ_API_KEY the same way)
  python tools\\extract_gazette.py notice.pdf "https://source-url-of-the-pdf" --dry-run
  python tools\\extract_gazette.py notice.pdf "https://source-url-of-the-pdf"

Groq can't read PDF files, so the text is extracted here first (works for digitally
generated gazettes; scanned image-only PDFs need OCR or the Claude option). Pages are sent
in small chunks and paced to stay inside the free plan's tokens-per-minute limit.
Owner names in the notice are deliberately NOT stored.
"""
import base64, difflib, json, os, re, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")

GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"
# Flash-Lite first: faster and far less often "busy" on the free tier; 3.8 Flash as backup.
GEMINI_MODELS = [m for m in dict.fromkeys(
    [os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite"), "gemini-3.5-flash-lite", "gemini-3.8-flash"]) if m]
GEMINI_MODEL = GEMINI_MODELS[0]
GEMINI_MAX_MB = 45                # Gemini accepts PDFs up to 50 MB / 1000 pages
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b")
# Free plan: ~8,000 tokens/minute for gpt-oss-120b, so one request (text in + reply out) must stay well
# below that: ~6,000 characters of text (~2–3k tokens; Tamil uses more) + up to 3,000 reply tokens.
CHUNK_CHARS = int(os.environ.get("GAZETTE_CHUNK_CHARS", "6000"))
OVERLAP_CHARS = 400            # long pages are split with overlap so a row on the cut isn't lost
MAX_REPLY_TOKENS = 3000
ANTHROPIC_MODEL = "claude-sonnet-5-5"
FUZZY_CUTOFF = 0.88   # stricter than it looks: "Perur" vs "Peranur" scores 0.83 and must NOT match

PROMPT = """This is (part of) an Indian government gazette notice for land acquisition (road / highway).
Extract EVERY land row in the schedule. Return ONLY JSON:
{"project": "... or null", "act_section": "NH Act 1956 s.3A | s.3D | TN Highways Act 2001 s.15(1) | other | null",
 "notification_no": "... or null", "date": "YYYY-MM-DD or null",
 "rows": [{"district": "...", "taluk": "...", "village": "...", "survey_no": "...",
           "new_subdivision": "... or null", "area_to_acquire_m2": number or null}]}
Rules: survey_no exactly as printed (e.g. "31/5C"); district/taluk/village from the nearest heading
above the row; convert hectares to m2 (x10000); "0.01.25" (hect.ares.sq.m) -> m2; do NOT include owner
names or any other personal details; if this part has no schedule rows return "rows": []."""


def pdf_pages(path):
    try:
        from pypdf import PdfReader
    except ImportError:
        sys.exit("Install the PDF reader first:  python -m pip install pypdf")
    return [(p.extract_text() or "") for p in PdfReader(path).pages]


def chunks(pages, size=None):
    """Group pages into chunks of about `size` characters (long pages are split)."""
    size = size or CHUNK_CHARS
    overlap = min(OVERLAP_CHARS, size // 3)
    out, cur = [], ""
    for i, t in enumerate(pages, 1):
        t = f"\n--- page {i} ---\n" + re.sub(r"[ \t]+", " ", t)
        while len(t) > size:
            out.append(t[:size]); t = t[size - overlap:]
        if len(cur) + len(t) > size and cur:
            out.append(cur); cur = ""
        cur += t
    if cur.strip():
        out.append(cur)
    return out


def parse_json(text):
    text = text[text.find("{"): text.rfind("}") + 1]
    return json.loads(text)


def groq_call(prompt_text, api_key, retries=6):
    body = {"model": GROQ_MODEL, "temperature": 0, "max_tokens": MAX_REPLY_TOKENS,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": PROMPT}, {"role": "user", "content": prompt_text}]}
    if GROQ_MODEL.startswith("openai/gpt-oss"):
        body["reasoning_effort"] = "low"          # fewer hidden reasoning tokens on the free plan
    for attempt in range(retries):
        req = urllib.request.Request(GROQ_URL, data=json.dumps(body).encode(), method="POST", headers={
            "Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "land-viewer-gazette"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                resp = json.load(r)
            used = (resp.get("usage") or {}).get("total_tokens", 0)
            return parse_json(resp["choices"][0]["message"]["content"]), used
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:400]
            if e.code == 429:                                   # free-plan rate limit: wait exactly as told
                if "per day" in detail.lower() or "tpd" in detail.lower() or "rpd" in detail.lower():
                    sys.exit("Groq free-plan DAILY limit reached. Try again tomorrow (or use a smaller PDF).")
                wait = float(e.headers.get("retry-after") or 20) + 1
                print(f"  rate limit, waiting {wait:.0f}s …"); time.sleep(wait); continue
            if e.code == 400 and "reasoning_effort" in detail and "reasoning_effort" in body:
                body.pop("reasoning_effort"); continue           # model doesn't take that option
            if e.code == 400 and "json" in detail.lower() and "response_format" in body:
                body.pop("response_format"); continue            # model without JSON mode
            if e.code == 401:
                sys.exit("Groq rejected the key (401). Check GROQ_API_KEY.")
            if e.code == 413:
                sys.exit("Chunk too large for this model. Retry with:  set GAZETTE_CHUNK_CHARS=5000")
            if e.code >= 500 and attempt < retries - 1:
                time.sleep(5); continue
            sys.exit(f"Groq error {e.code}: {detail}")
        except (ValueError, KeyError) as e:
            if attempt < retries - 1:
                print("  model reply wasn't valid JSON, retrying …"); continue
            sys.exit(f"Could not read the model's reply: {e}")
    sys.exit("Gave up after repeated rate limits. Try again later (free plan daily limit?).")


def extract_with_groq(pdf_path, api_key):
    pages = pdf_pages(pdf_path)
    text_len = sum(len(p.strip()) for p in pages)
    if text_len < 200:
        sys.exit("This PDF has almost no text (probably scanned images). Groq can't read it: "
                 "set GEMINI_API_KEY instead (Gemini reads scanned pages, free tier).")
    parts = chunks(pages)
    print(f"{len(pages)} pages, {text_len:,} characters -> {len(parts)} request(s) to Groq ({GROQ_MODEL})")
    notice = {"project": None, "act_section": None, "notification_no": None, "date": None, "rows": []}
    seen = set()
    for i, part in enumerate(parts, 1):
        print(f"  part {i}/{len(parts)} …")
        got, _used = groq_call(part, api_key)      # rate limits are handled inside (waits as Groq says)
        for k in ("project", "act_section", "notification_no", "date"):
            if not notice[k] and got.get(k):
                notice[k] = got[k]
        for r in got.get("rows", []):
            if not (r.get("village") and r.get("survey_no")):
                continue
            key = (_k(r["village"]), re.sub(r"\s+", "", str(r["survey_no"]).upper()))   # overlap -> duplicates
            if key not in seen:
                seen.add(key); notice["rows"].append(r)
    return notice



ROW_SCHEMA = {
    "type": "object",
    "properties": {
        "project": {"type": "string"}, "act_section": {"type": "string"},
        "notification_no": {"type": "string"}, "date": {"type": "string"},
        "rows": {"type": "array", "items": {"type": "object", "properties": {
            "district": {"type": "string"}, "taluk": {"type": "string"}, "village": {"type": "string"},
            "survey_no": {"type": "string"}, "new_subdivision": {"type": "string"},
            "area_to_acquire_m2": {"type": "number"}}, "required": ["village", "survey_no"]}},
    },
    "required": ["rows"],
}
GEMINI_PROMPT = PROMPT + "\nLeave out any field you can't find instead of guessing."


def _gemini_text(resp):
    """Pull the answer text out of either API's response shape."""
    if isinstance(resp.get("output_text"), str):
        return resp["output_text"]
    for step in reversed(resp.get("steps") or []):                       # Interactions API
        texts = [c.get("text", "") for c in step.get("content") or [] if isinstance(c, dict)]
        if any(texts):
            return "".join(texts)
    for out in resp.get("outputs") or []:
        if isinstance(out, dict) and out.get("text"):
            return out["text"]
    parts = (((resp.get("candidates") or [{}])[0].get("content") or {}).get("parts") or [])   # generateContent
    return "".join(p.get("text", "") for p in parts)


def _gemini_post(url, body, api_key):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={
        "x-goog-api-key": api_key, "Content-Type": "application/json", "User-Agent": "land-viewer-gazette"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.load(r)


def _gemini_routes(model, b64):
    """Current API (Interactions) first, then the older generateContent API."""
    return [
        ("interactions", f"{GEMINI_BASE}/interactions", {
            "model": model,
            "input": [{"type": "document", "data": b64, "mime_type": "application/pdf"},
                      {"type": "text", "text": GEMINI_PROMPT}],
            "response_format": {"type": "text", "mime_type": "application/json", "schema": ROW_SCHEMA}}),
        ("generateContent", f"{GEMINI_BASE}/models/{model}:generateContent", {
            "contents": [{"parts": [{"inline_data": {"mime_type": "application/pdf", "data": b64}},
                                    {"text": GEMINI_PROMPT}]}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0}}),
    ]


def _short(detail):
    try:
        return json.loads(detail).get("error", {}).get("message", detail)[:300]
    except ValueError:
        return detail[:300]


def extract_with_gemini(pdf_path, api_key):
    size_mb = os.path.getsize(pdf_path) / 1e6
    if size_mb > GEMINI_MAX_MB:
        sys.exit(f"PDF is {size_mb:.0f} MB; Gemini takes up to ~50 MB. Split it first.")
    b64 = base64.b64encode(open(pdf_path, "rb").read()).decode()
    last = ""
    for model in GEMINI_MODELS:
        print(f"Sending {size_mb:.1f} MB PDF to Gemini ({model}) – scanned pages are read too …")
        t0, routes, busy, bad_json, rate_waits = time.time(), _gemini_routes(model, b64), 0, 0, 0
        while routes:
            name, url, body = routes[0]
            try:
                result = parse_json(_gemini_text(_gemini_post(url, body, api_key)))
                print(f"  done in {time.time() - t0:.0f}s")
                return result
            except urllib.error.HTTPError as e:
                detail = e.read().decode(errors="replace")[:800]
                last = f"{model} {name}: {e.code} {_short(detail)}"
                if e.code in (401, 403):
                    sys.exit(f"Gemini rejected the key ({e.code}). Check GEMINI_API_KEY.\n{_short(detail)}")
                if e.code == 429 and "prepayment" in detail.lower():
                    sys.exit("Gemini: 'prepayment credits depleted' – this key's project has billing linked. "
                             "Use a key from a project that shows 'Free tier' in AI Studio.")
                if e.code == 429 and ("limit: 0" in detail or "PerDay" in detail or "per day" in detail.lower()):
                    print(f"  {model}: no free quota left today, trying the next model …"); break
                if e.code == 429 and rate_waits < 3:
                    m = re.search(r'"retryDelay":\s*"(\d+)', detail)
                    wait = min(60.0, float(e.headers.get("retry-after") or (m.group(1) if m else 20))) + 1
                    rate_waits += 1
                    print(f"  rate limit, waiting {wait:.0f}s …"); time.sleep(wait); continue
                if e.code in (500, 502, 503, 504):
                    busy += 1
                    if busy < 2:
                        print(f"  {model} busy ({e.code}), one retry in 5s …"); time.sleep(5); continue
                    print(f"  {model} still busy, switching model …"); break
                if e.code in (400, 404) and len(routes) > 1:
                    print(f"  {name} API not accepted ({e.code}), trying {routes[1][0]} …"); routes.pop(0); continue
                print(f"  {model}: {e.code} {_short(detail)} – trying the next model …"); break
            except (ValueError, KeyError) as e:
                bad_json += 1
                last = f"{model}: unreadable reply ({e})"
                if bad_json < 2:
                    print("  reply wasn't valid JSON, retrying …"); continue
                break
            except (urllib.error.URLError, TimeoutError) as e:
                sys.exit(f"Network problem reaching Gemini: {getattr(e, 'reason', e)}")
    sys.exit(f"Gemini: no model succeeded. Last error: {last}\n"
             "Try again in a few minutes, or use Groq for text PDFs (set GROQ_API_KEY, remove GEMINI_API_KEY).")

def extract_with_anthropic(pdf_path):
    try:
        import anthropic
    except ImportError:
        sys.exit("python -m pip install anthropic   (or use GROQ_API_KEY instead)")
    client = anthropic.Anthropic()
    pdf_b64 = base64.standard_b64encode(open(pdf_path, "rb").read()).decode()
    msg = client.messages.create(model=ANTHROPIC_MODEL, max_tokens=16000, messages=[{"role": "user", "content": [
        {"type": "document", "source": {"type": "base64", "media_type": "application/pdf", "data": pdf_b64}},
        {"type": "text", "text": PROMPT}]}])
    return parse_json("".join(b.text for b in msg.content if b.type == "text"))


def extract(pdf_path):
    if os.environ.get("GEMINI_API_KEY"):
        return extract_with_gemini(pdf_path, os.environ["GEMINI_API_KEY"])
    if os.environ.get("GROQ_API_KEY"):
        return extract_with_groq(pdf_path, os.environ["GROQ_API_KEY"])
    if os.environ.get("ANTHROPIC_API_KEY"):
        return extract_with_anthropic(pdf_path)
    sys.exit("Set an AI key first (free at aistudio.google.com):\n"
             "  PowerShell:      $env:GEMINI_API_KEY=\"your-key\"\n"
             "  Command Prompt:  set GEMINI_API_KEY=your-key\n"
             "(or GROQ_API_KEY the same way – console.groq.com, text PDFs only)")


def _k(s):
    s = re.sub(r"\(.*?\)", "", str(s or "").lower())            # drop "(Ct)" etc.
    return re.sub(r"(.)\1+", r"\1", re.sub(r"[^a-z]", "", s))  # Illuppur ~ Iluppur


def match_village(name, villages, district=None, names=None, v_district=None):
    """villages: {code: name}. If the notice names a district we have loaded, only match inside it
    (two districts can have villages with the same name)."""
    if district and names and v_district:
        dk = difflib.get_close_matches(_k(district), {_k(n): c for c, n in names["district"].items()}, n=1, cutoff=0.8)
        if dk:
            dcode = {_k(n): c for c, n in names["district"].items()}[dk[0]]
            villages = {c: v for c, v in villages.items() if v_district.get(c) == dcode}
    key = _k(name)
    cands = {_k(v): code for code, v in villages.items()}
    if key in cands:
        return cands[key], "exact"
    best = difflib.get_close_matches(key, cands.keys(), n=1, cutoff=FUZZY_CUTOFF)
    return (cands[best[0]], "fuzzy") if best else (None, None)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) < 2:
        sys.exit(__doc__)
    pdf, src = args[0], args[1]
    dry = "--dry-run" in sys.argv
    if not os.path.exists(pdf):
        sys.exit(f"File not found: {pdf}")
    names = json.load(open(os.path.join(DATA, "names.json"), encoding="utf-8"))
    v_district = {f["properties"]["code"]: f["properties"].get("d")
                  for f in json.load(open(os.path.join(DATA, "villages.geojson")))["features"]}
    notice = extract(pdf)
    out_rows, unmatched, fuzzy = [], set(), set()
    for r in notice["rows"]:
        code, how = match_village(r["village"], names["village"], r.get("district"), names, v_district)
        if not code:
            unmatched.add(r["village"]); continue
        if how == "fuzzy":
            fuzzy.add(f'{r["village"]} -> {names["village"][code]}')
        out_rows.append({"village_lgd": code, "village": names["village"][code], "survey_no": str(r["survey_no"]).strip(),
                         "project": notice.get("project"), "act_section": notice.get("act_section"),
                         "notification_no": notice.get("notification_no"), "date": notice.get("date"),
                         "area_to_acquire_m2": r.get("area_to_acquire_m2"), "source_url": src})
    print(f"{len(notice['rows'])} rows in the notice · {len(out_rows)} matched to loaded villages · "
          f"{len(unmatched)} villages not in loaded districts: {sorted(unmatched)[:10]}")
    if fuzzy:
        print("CHECK these approximate village matches:\n  " + "\n  ".join(sorted(fuzzy)))
    if dry:
        print(json.dumps(out_rows[:5], indent=1, ensure_ascii=False))
        print("(dry run – nothing saved)")
        return
    path = os.path.join(DATA, "road_notifications.json")
    store = json.load(open(path, encoding="utf-8"))
    store["rows"] = store.get("rows", []) + out_rows
    json.dump(store, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"Saved {len(out_rows)} rows -> {path}. Restart server.py to load.")


if __name__ == "__main__":
    main()
