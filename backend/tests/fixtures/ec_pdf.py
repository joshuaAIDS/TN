def _esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def make_pdf(lines: list[str], per_page: int = 50) -> bytes:
    pages = [lines[i : i + per_page] for i in range(0, max(len(lines), 1), per_page)]
    objs: list[bytes] = []
    n_pages = len(pages)
    kids = " ".join(f"{3 + 2 * i} 0 R" for i in range(n_pages))
    font_id = 3 + 2 * n_pages
    objs.append(b"<</Type/Catalog/Pages 2 0 R>>")
    objs.append(f"<</Type/Pages/Kids[{kids}]/Count {n_pages}>>".encode())
    for i, chunk in enumerate(pages):
        content_id = 4 + 2 * i
        objs.append(
            f"<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Contents {content_id} 0 R"
            f"/Resources<</Font<</F1 {font_id} 0 R>>>>>>".encode()
        )
        body = "BT /F1 9 Tf 11 TL 20 570 Td " + " T* ".join(f"({_esc(t)}) Tj" for t in chunk) + " ET"
        data = body.encode("latin-1")
        objs.append(b"<</Length " + str(len(data)).encode() + b">>\nstream\n" + data + b"\nendstream")
    objs.append(b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>")

    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<</Size {len(objs) + 1}/Root 1 0 R>>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


EC_LINES = [
    "ENCUMBRANCE CERTIFICATE  Survey No 369  Village Vilathuppatti",
    "Sl Doc No/Year Reg Date Nature of Document Amount Executant Claimant",
    "1 1234/2015 12-03-2015 Sale Deed Rs. 500000 RAMU KUMAR",
    "2 2345/2016 10-05-2016 Simple Mortgage Rs. 300000 KUMAR ABC BANK",
    "3 3456/2018 11-06-2018 Mortgage Receipt for document 2345/2016 ABC BANK KUMAR",
    "4 4567/2019 02-02-2019 Mortgage Rs. 100000 KUMAR XYZ FINANCE",
]
