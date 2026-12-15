"""_post: JSON POST with retries for the AI providers."""
import json
import time
import urllib.error
import urllib.request

from core.errors import FetchError


BUSY_CODES = (429, 500, 503, 529)


def _retry_after(value: str | None) -> int:
    """Seconds from a Retry-After header; 0 when it is missing or an HTTP date."""
    try:
        return int(value or 0)
    except ValueError:
        return 0


def _post(url: str, body: dict, headers: dict, tries: int = 4) -> dict:
    """JSON POST to an AI provider, waiting and retrying while it reports itself busy."""
    data = json.dumps(body).encode()
    for attempt in range(tries):
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", **headers})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:300]
            busy = e.code in BUSY_CODES
            if busy and attempt < tries - 1:
                wait = _retry_after(e.headers.get("retry-after")) or 8 * (attempt + 1)
                print(f"[ai] busy ({e.code}), waiting {wait}s", flush=True)
                time.sleep(min(wait, 30))
                continue
            raise FetchError(f"The AI provider {'is busy' if busy else 'refused the request'} ({e.code}): {detail}",
                             503 if busy else 502)
        except urllib.error.URLError as e:
            raise FetchError(f"The AI provider could not be reached: {e.reason}", 502)
        except (TimeoutError, OSError) as e:
            raise FetchError(f"The AI provider did not answer in time: {e}", 504)
    raise FetchError("The AI provider stayed busy. Try again in a minute.", 503)
