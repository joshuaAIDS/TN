"""Regression tests for Andhra Pradesh multi-state backend support."""
import csv
import json
import tempfile
import unittest
from pathlib import Path

import _targets  # noqa: F401
import numpy as np

import states
import fetcher_bridge
from environment import SoilType
from services import ap_portals, guideline_service, telugu, uploads
from services.ecourts_service import districts as ec_districts
from tools import ap_cadastrals


class TestStatesModule(unittest.TestCase):
    def test_state_resolution_and_data_dir(self):
        self.assertEqual(states.resolve_state("tn"), "TN")
        self.assertEqual(states.resolve_state("Andhra Pradesh"), "AP")
        self.assertEqual(states.resolve_state("all"), "ALL")
        self.assertEqual(states.resolve_state("both"), "ALL")
        self.assertEqual(Path(states.resolve_data_dir("/tmp/b", "TN", "")).name, "data")
        self.assertEqual(Path(states.resolve_data_dir("/tmp/b", "AP", "")).name, "data_ap")
        srcs = states.state_sources("/tmp/b", "ALL")
        self.assertEqual([(c, Path(p).name) for c, p in srcs], [("TN", "data"), ("AP", "data_ap")])

    @unittest.skipUnless(
        (Path(__file__).resolve().parents[1] / "data" / "districts" / "index.json").is_file()
        and (Path(__file__).resolve().parents[1] / "data_ap" / "districts" / "index.json").is_file(),
        "both data and data_ap not present",
    )
    def test_combined_registry_loads_tn_and_ap_districts(self):
        import parcel_store

        root = Path(__file__).resolve().parents[1]
        reg = parcel_store.Registry(str(root / "data"), sources=states.state_sources(str(root), "ALL"))
        self.assertEqual(reg.mode, "statewide")
        self.assertEqual(len(reg.districts), 51)
        by_state = {d["state"] for d in reg.districts}
        self.assertEqual(by_state, {"TN", "AP"})
        self.assertEqual(reg.dist_state["568"], "TN")
        self.assertEqual(reg.dist_state["503"], "AP")

    def test_fetcher_bridge_ap_routes_allowed_and_tn_untouched(self):
        self.assertEqual(fetcher_bridge.PREFIX["ap"], "/api/ap")
        self.assertEqual(
            fetcher_bridge.ALLOWED["ap"],
            {("GET", "links"), ("GET", "sros"), ("POST", "ec-start"), ("POST", "ec-submit"), ("POST", "temple")},
        )
        self.assertIn("ec", fetcher_bridge.ALLOWED)
        self.assertIn("ecourts", fetcher_bridge.ALLOWED)


class TestApCadastralsAndTelugu(unittest.TestCase):
    def test_split_parcel_num(self):
        self.assertEqual(ap_cadastrals.split_parcel_num("415/A"), ("415", "A"))
        self.assertEqual(ap_cadastrals.split_parcel_num("290-B"), ("290", "B"))
        self.assertEqual(ap_cadastrals.split_parcel_num("120"), ("120", ""))
        self.assertEqual(ap_cadastrals.split_parcel_num("100-1050"), ("100-1050", ""))

    def test_telugu_transliteration_and_match_key(self):
        self.assertTrue(telugu.has_telugu("కడప"))
        self.assertFalse(telugu.has_telugu("Kadapa"))
        self.assertEqual(telugu.to_latin("కడప"), "kadapa")
        self.assertEqual(telugu.match_key("కడప"), telugu.match_key("Kadapa"))
        self.assertEqual(telugu.match_key("రామస్వామి"), telugu.match_key("raamasvaami"))

    def test_ap_matcher_resolves_mandal_aliases_and_ho_suffixes(self):
        rows = [
            ("503", "5388", "Valmikipuram", "596086", "Valmikipuram"),
            ("504", "5230", "Kadapa", "930465", "Chemmumiapeta"),
            ("505", "4913", "Kakinada (Rural)", "587505", "Sarpavaram"),
            ("505", "4907", "Rajahmundry Rural", "587400", "Dowleswaram"),
            ("505", "4929", "K Gangavaram", "587710", "Yerrapothavaram"),
            ("506", "5070", "Chilakaluripet H/O.Purushotha Patnam", "590195", "Pasumarru"),
            ("506", "5090", "Cherukupalle H/O Arumbaka", "590445", "Arepalli"),
            ("520", "4848", "G.Madugula", "584830", "Pinalochili"),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            lgd = Path(tmp) / "lgd.csv"
            with lgd.open("w", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                w.writerow(["State Name(In English)", "District code", "Subdistrict code", "Subdistrict Name(In English)", "Village code", "Village Name(In English)"])
                for dc, tc, tn, vc, vn in rows:
                    w.writerow(["ANDHRA PRADESH", dc, tc, tn, vc, vn])
            m = ap_cadastrals.APMatcher(str(lgd))
            cases = [
                ("Chittoor", "Vayalpad", "5388"),
                ("Y.S.R.", "Cuddapah", "5230"),
                ("East Godavari", "Kakinada Urban", "4913"),
                ("East Godavari", "Rajahmundry", "4907"),
                ("East Godavari", "Gangavaram (K)", "4929"),
                ("Guntur", "Chilakaluripet", "5070"),
                ("Guntur", "Cherukupalle", "5090"),
                ("Visakhapatnam", "Gangaraju Madugula", "4848"),
            ]
            for d_name, m_name, want_tc in cases:
                _, got_tc, _ = m.resolve(d_name, m_name, "Unknown Village", "0000000")
                self.assertEqual(got_tc, want_tc, (d_name, m_name))

    @unittest.skipUnless((Path(__file__).resolve().parents[1] / "data_ap" / "names.json").is_file(), "data_ap not present")
    def test_ap_data_has_no_unresolved_mandals_or_out_of_state_metros(self):
        data_ap = Path(__file__).resolve().parents[1] / "data_ap"
        names = json.loads((data_ap / "names.json").read_text(encoding="utf-8"))
        vi = json.loads((data_ap / "villages_index.json").read_text(encoding="utf-8"))
        amenities = json.loads((data_ap / "amenities.geojson").read_text(encoding="utf-8"))
        self.assertEqual([k for k in names["taluk"] if k.startswith("AP")], [])
        self.assertEqual([r for r in vi if str(r.get("t", "")).startswith("AP")], [])
        self.assertEqual([f for f in amenities["features"] if f["properties"].get("cat") == "metro"], [])


class TestApEcourtsGuidelineSrosAndSoil(unittest.TestCase):
    def test_ecourts_ap_and_tn_districts(self):
        self.assertEqual(ec_districts.find_district_in_state("Anantapur", "AP"), ("2", "2", "Ananthapur"))
        self.assertEqual(ec_districts.find_district_in_state("Y.S.R.", "AP"), ("2", "7", "Kadapa"))
        self.assertEqual(ec_districts.find_district_in_state("Visakhapatnam", "AP"), ("2", "20", "Visakapatnam"))
        self.assertEqual(ec_districts.find_district_in_state("Chennai", "TN"), ("10", "13", "Chennai"))
        self.assertEqual(ec_districts.find_district("Anantapur"), ("", ""))

    def test_guideline_ap_rates(self):
        tn = guideline_service.rates("TN")
        ap = guideline_service.rates("AP")
        self.assertEqual((tn["stamp_duty_pct"], tn["reg_fee_pct"]), (7.0, 2.0))
        self.assertEqual((ap["stamp_duty_pct"], ap["reg_fee_pct"]), (6.5, 1.0))

    def test_ap_sros_lookup(self):
        sros = ap_portals.load_sros()
        self.assertGreaterEqual(len(sros), 290)
        hits = ap_portals.find_sros("Tenali")
        self.assertTrue(any(h["code"] == "713" for h in hits))
        # Valmikipuram must not falsely match Malikipuram; falls back to district when provided.
        self.assertEqual(ap_portals.find_sros("Valmikipuram"), [])
        chittoor_hits = ap_portals.find_sros("Valmikipuram", district="Chittoor")
        self.assertTrue(any("CHITTOOR" in h["label"] for h in chittoor_hits))
        # LGD suffixes like "H/O ..." and "(Rural)" strip cleanly before matching SROs.
        self.assertEqual(ap_portals.find_sros("Chilakaluripet H/O.Purushotha Patnam", district="Guntur")[0]["code"], "721")
        self.assertEqual(ap_portals.find_sros("Kakinada (Rural)", district="East Godavari")[0]["code"], "413")

    def test_uploads_parses_ap_ec_header_and_meebhoomi_1b_fields(self):
        ec_text = (
            "ANDHRA PRADESH REGISTRATION & STAMPS DEPARTMENT\n"
            "Statement of Encumbrance on Property\n"
            "SRO Name : TENALI(713)\n"
            "Village Name : Pasumarru\n"
            "Sy.No : 498/1\n"
            "Search Period : 01/01/2015 To 31/12/2025\n"
            "No Encumbrances Found\n"
        )
        self.assertEqual(uploads.detect_kind(ec_text), "ec")
        head = uploads.read_ec_header(ec_text)
        self.assertEqual(head["sro"], "TENALI(713)")
        self.assertEqual(head["reg_village"], "Pasumarru")
        self.assertEqual(head["survey"], "498/1")
        self.assertEqual((head["from"], head["to"]), ("01/01/2015", "31/12/2025"))
        self.assertEqual(uploads._iso(head["from"]), "2015-01-01")
        self.assertTrue(head["nil"])

        ror_text = (
            "Meebhoomi ROR-1B\n"
            "Khata No : 124\n"
            "District : Guntur\n"
            "Mandal : Chilakaluripet\n"
            "Village : Pasumarru\n"
            "Pattadar Name : Subba Rao\n"
            "498/1 0-50 Metta\n"
        )
        self.assertEqual(uploads.detect_kind(ror_text), "patta")
        pat = uploads.read_patta_text(ror_text)
        self.assertEqual(pat["fields"]["District"], "Guntur")
        self.assertEqual(pat["fields"]["Taluk"], "Chilakaluripet")
        self.assertEqual(pat["fields"]["Owner(s)"], "Subba Rao")
        self.assertEqual(pat["surveys"], ["498/1"])

    def test_soil_type_loads_soil_ap_npz(self):
        with tempfile.TemporaryDirectory() as tmp:
            soil_dir = Path(tmp) / "soil"
            soil_dir.mkdir()
            np.savez_compressed(
                soil_dir / "soil_ap.npz",
                wrb=np.array([[29]], np.int8),
                clay=np.array([[450]], np.uint16),
                sand=np.array([[250]], np.uint16),
                silt=np.array([[300]], np.uint16),
                transform=np.array((80.0, 16.0, 0.0025, 0.0025)),
                wrb_names=np.array(["Acrisols"] * 29 + ["Vertisols"]),
                source=np.array("SoilGrids AP test"),
            )
            st = SoilType(tmp, state="AP")
            res = st.check(15.99875, 80.00125)
            self.assertEqual(res["status"], "ok")
            self.assertEqual(res["group"], "Vertisols")
            self.assertEqual(res["risk"], "high")
            self.assertEqual(res["tamil"], "")


if __name__ == "__main__":
    unittest.main()
