"""be_gentle: per-context 429 counter, diagnostics log and optional resource blocking."""
from .rate_state import BLOCK_TYPES, DIAG_LIMIT, _diag, _rate_hits


def be_gentle(context, block=None) -> None:
    """Count HTTP 429 replies and keep a short log of browser errors for this context until it closes."""
    key = id(context)
    _rate_hits[key] = 0
    log = _diag[key] = []

    def note(line: str) -> None:
        if len(log) < DIAG_LIMIT:
            log.append(line)

    def on_response(r) -> None:
        if r.status == 429:
            _rate_hits[key] = _rate_hits.get(key, 0) + 1
        if r.status >= 400:
            note(f"HTTP {r.status} {r.url.split('?')[0][-70:]}")

    def on_close(_ctx=None) -> None:
        # id() values are reused after a context is freed, so stale entries must not outlive it.
        _rate_hits.pop(key, None)
        _diag.pop(key, None)

    def watch(page) -> None:
        page.on("console", lambda m: m.type == "error" and note(f"console: {m.text[:150]}"))
        page.on("pageerror", lambda e: note(f"js error: {str(e)[:150]}"))

    context.on("response", on_response)
    context.on("requestfailed", lambda rq: note(f"failed {rq.url.split('?')[0][-70:]} ({rq.failure})"))
    context.on("close", on_close)
    for pg in context.pages:
        watch(pg)
    context.on("page", watch)

    # Request interception changes how the portal behaves, so nothing is blocked unless ESERVICES_BLOCK is set.
    if BLOCK_TYPES:
        context.route("**/*", lambda route: route.abort()
                      if route.request.resource_type in BLOCK_TYPES else route.continue_())
