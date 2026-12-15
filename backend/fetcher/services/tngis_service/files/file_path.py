import os
import re

from ..config import DOWNLOAD_DIR


def file_path(name):
    if not re.fullmatch(r"[\w.\-]{1,80}", name or ""):
        return ""
    return os.path.join(DOWNLOAD_DIR, name)
