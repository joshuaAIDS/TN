"""Per-browser-context HTTP 429 counts and diagnostics, shared by be_gentle, diag_summary and rate_limited."""
import os

from .constants import RATE_LIMIT_MSG

BLOCK_TYPES = tuple(t for t in os.environ.get("ESERVICES_BLOCK", "").replace(" ", "").split(",") if t)
DIAG_LIMIT = 40
_rate_hits: dict[int, int] = {}
_diag: dict[int, list[str]] = {}

__all__ = ["BLOCK_TYPES", "DIAG_LIMIT", "RATE_LIMIT_MSG", "_diag", "_rate_hits"]
