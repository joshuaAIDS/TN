"""Check the direct village-list call (no browser): three small requests to eservices.tn.gov.in.

  python scripts\\test_eservices_ajax.py              (Kancheepuram 03 / taluk 01)
  python scripts\\test_eservices_ajax.py 22 14/Y      (Pudukkottai / Illupur)

Prints each raw reply and the parsed villages.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.errors import FetchError  # noqa: E402
from services import eservices_ajax as ea  # noqa: E402

district = sys.argv[1] if len(sys.argv) > 1 else "03"
taluk = sys.argv[2] if len(sys.argv) > 2 else "01/Y"
try:
    opener, form_url = ea.open_session()
    print("1. session ok · form page:", form_url[:90], "…")
    t_text, t_ctype = ea._choose_district(opener, form_url, district)
    print(f"2. taluk reply ({t_ctype}, {len(t_text)} chars):\n   {' '.join(t_text.split())[:300]}")
    print(f"   parsed taluks: {ea.parse_options(t_text)[:6]}")
    text, ctype = ea._ajax_raw(opener, form_url, ser="vill", distcode=district, talukcode=taluk.split("/")[0])
    print(f"3. village reply ({ctype}, {len(text)} chars):\n   {' '.join(text.split())[:400]}")
    villages = ea.parse_options(text)
    print(f"4. parsed {len(villages)} villages · first: {villages[:5]}")
    print("   RESULT: direct loading works" if villages else "   RESULT: the reply could not be read")
except FetchError as e:
    print("FAILED:", e)
