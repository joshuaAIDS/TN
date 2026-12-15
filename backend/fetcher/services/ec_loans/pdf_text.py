"""pdf_text: read the text of an EC PDF."""
from core.errors import FetchError


def pdf_text(path: str) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:
        raise FetchError("pypdf is not installed in the fetcher's Python (pip install pypdf).", 500)
    try:
        reader = PdfReader(path)
        return "\n".join((page.extract_text() or "") for page in reader.pages)
    except Exception as e:
        raise FetchError(f"The EC PDF could not be read: {e}", 500)
