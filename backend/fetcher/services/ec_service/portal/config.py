from core.config import TNREGINET_PROXY_ORIGIN

# Without ?UserLocaleID=en the form's dropdown labels are Tamil, so English place names cannot match them.
PORTAL_HOST = "tnreginet.gov.in"
TNREGINET_ORIGIN = TNREGINET_PROXY_ORIGIN or f"https://{PORTAL_HOST}"
TNREGINET_HOME_URL = f"{TNREGINET_ORIGIN}/portal/?UserLocaleID=en"
ORIGIN_MODE = "PROXY" if TNREGINET_PROXY_ORIGIN else "DIRECT"

print(f"[ec] portal origin = {TNREGINET_ORIGIN} ({ORIGIN_MODE})", flush=True)
