import os

from .paths import DOWNLOAD_DIR


def download_path(sid: str) -> str:
    return os.path.join(DOWNLOAD_DIR, f"{sid}.pdf")
