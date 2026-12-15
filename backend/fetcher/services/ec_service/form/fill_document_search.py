from core.errors import FetchError

from ..portal_selectors import DOC_TYPE_SELECT, DOCUMENT_NO_INPUT, SRO_SELECT, YEAR_SELECT
from .select_field import _select_or_raise


def _fill_document_search(page, payload: dict) -> None:
    """Document Number mode: statewide SRO, document number, year and document type."""
    sro = payload.get("sro", "")
    document_no = payload.get("document_no", "")
    doc_year = payload.get("doc_year", "")
    doc_type = payload.get("doc_type", "")
    if not all([sro, document_no, doc_year, doc_type]):
        raise FetchError("sro, document_no, doc_year, and doc_type are all required", 400)

    _select_or_raise(page, SRO_SELECT, payload.get("sro_code", ""), sro, "document SRO")
    page.locator(DOCUMENT_NO_INPUT).fill(document_no)
    try:
        page.locator(YEAR_SELECT).select_option(value=doc_year)
    except Exception:
        raise FetchError(f"The tnreginet.gov.in EC form does not offer the year '{doc_year}'.", 400)
    try:
        page.locator(DOC_TYPE_SELECT).select_option(value=doc_type)
    except Exception:
        raise FetchError(f"The tnreginet.gov.in EC form does not offer the document type '{doc_type}'.", 400)
