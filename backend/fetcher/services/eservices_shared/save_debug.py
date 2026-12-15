"""save_debug: screenshot + HTML of every open tab."""
import os
import time

from .constants import DEBUG_DIR


def save_debug(pages, tag: str) -> str:
    os.makedirs(DEBUG_DIR, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    saved = []
    for i, p in enumerate(pages):
        base = os.path.join(DEBUG_DIR, f"{tag}_{stamp}_tab{i}")
        try:
            p.screenshot(path=base + ".png", full_page=True)
            with open(base + ".html", "w", encoding="utf-8") as f:
                f.write(p.content())
            saved.append(base + ".png")
        except Exception:
            pass
    return ", ".join(saved) or "(no screenshot)"
