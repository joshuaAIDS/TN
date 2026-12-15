from core.json_files import read_json

from ..paths import DOCUMENT_SRO_PATH


def get_document_sros() -> list[dict]:
    return read_json(DOCUMENT_SRO_PATH)
