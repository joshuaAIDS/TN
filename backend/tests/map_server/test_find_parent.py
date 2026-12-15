"""/api/find: exact survey first, else the nearest parent survey in the 2023-24 snapshot."""
import _targets
import pytest

import parcel_store

app = _targets.load("map_app")


@pytest.mark.parametrize("asked,lineage", [
    ("148/1A2", ["148/1A2", "148/1A", "148/1", "148"]),
    (" 148 / 1a ", ["148/1A", "148/1", "148"]),
    ("148", ["148"]),
    ("148/", ["148/", "148"]),
    ("280A/2", ["280A/2", "280A"]),
    ("12/€", ["12/€"]),
])
def test_survey_lineage(asked, lineage):
    assert parcel_store.survey_lineage(asked) == lineage


def test_sub_division_rows_are_indexed_under_both_keys():
    assert parcel_store._survey_keys({"survey_number": "148", "sub_division": " 1a"}) == ("148", "148/1A")
    assert parcel_store._survey_keys({"survey_number": "148", "sub_division": None}) == ("148",)


class RecordingIndex(dict):
    def __init__(self, keys):
        super().__init__({("V1", k): [i] for i, k in enumerate(keys)})
        self.asked = []

    def get(self, key, default=None):
        self.asked.append(key)
        return super().get(key, default)


class FakeStore:
    def __init__(self, keys):
        self.by_vs = RecordingIndex(keys)


class FakeRegistry:
    mode = "statewide"
    village_district = {"V1": "D1"}

    def __init__(self, store):
        self._store = store

    def store(self, code):
        return self._store if code == "D1" else None


@pytest.fixture
def snapshot(monkeypatch):
    store = FakeStore(["148", "148/1"])
    monkeypatch.setattr(app, "REG", FakeRegistry(store))
    monkeypatch.setattr(app, "info", lambda st, i: {"row": i})
    return store.by_vs.asked


def test_exact_match(snapshot):
    assert app.find("V1", "148/1") == {"row": 1, "match": "exact", "requested": "148/1", "shown": "148/1"}


def test_newer_sub_division_falls_back_to_nearest_parent(snapshot):
    assert app.find("V1", "148/1a2") == {"row": 1, "match": "parent", "requested": "148/1A2", "shown": "148/1"}
    assert snapshot == [("V1", "148/1A2"), ("V1", "148/1A"), ("V1", "148/1")]     # one lookup per candidate


def test_unknown_survey_or_village(snapshot):
    assert app.find("V1", "999/1") is None
    assert app.find("NOPE", "148") is None

