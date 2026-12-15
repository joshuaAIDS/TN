import sys

import _targets
import pytest
from fixtures.ec_pdf import EC_LINES, make_pdf

loans = _targets.load("ec_loans")


def test_classify():
    assert loans.classify("Mortgage Receipt") == "loan closed"
    assert loans.classify("Simple Mortgage") == "loan"
    assert loans.classify("Deposit of Title Deeds") == "loan"
    assert loans.classify("Sale Deed") == "sale"
    assert loans.classify("Gift Settlement") == "gift"
    assert loans.classify("Release") == "loan closed"
    assert loans.classify("unknown thing") == "other"


@pytest.fixture
def ec_pdf(tmp_path):
    path = tmp_path / "ec.pdf"
    path.write_bytes(make_pdf(EC_LINES))
    return str(path)


def test_pdf_text_reads_synthetic_ec(ec_pdf):
    text = loans.pdf_text(ec_pdf)
    assert "1234/2015" in text and "Simple Mortgage" in text


def test_read_with_rules_entries(ec_pdf):
    entries = loans.read_with_rules(loans.pdf_text(ec_pdf))
    by_doc = {e["doc_no"]: e for e in entries}
    assert list(by_doc) == ["1234/2015", "2345/2016", "3456/2018", "4567/2019"]
    assert by_doc["1234/2015"]["nature"] == "sale deed"
    assert by_doc["1234/2015"]["amount"] == "500000"
    assert by_doc["1234/2015"]["date"] == "12-03-2015"
    assert by_doc["2345/2016"]["nature"] == "simple mortgage"
    assert by_doc["3456/2018"]["nature"] == "mortgage receipt"
    assert by_doc["3456/2018"]["refers_to"] == ["2345/2016"]
    assert by_doc["4567/2019"]["nature"] == "mortgage"


def test_find_loans_one_closed_one_open(ec_pdf):
    out = loans.find_loans(loans.read_with_rules(loans.pdf_text(ec_pdf)))
    assert out["open_loans"] == 1
    status = {l["doc_no"]: (l["status"], l["closed_by"]) for l in out["loans"]}
    assert status == {"2345/2016": ("closed", ["3456/2018"]), "4567/2019": ("open", [])}
    assert out["unmatched_closers"] == []
    assert out["verdict"] == "1 loan(s) with no release in this EC."
    kinds = {e["doc_no"]: e["kind"] for e in out["entries"]}
    assert kinds == {"1234/2015": "sale", "2345/2016": "loan", "3456/2018": "loan closed", "4567/2019": "loan"}


def test_analyse_end_to_end_uses_rules(ec_pdf, monkeypatch):
    monkeypatch.delenv("EC_USE_AI", raising=False)
    out = loans.analyse(ec_pdf)
    assert out["method"] == "rules" and out["note"] == ""
    assert out["open_loans"] == 1 and len(out["loans"]) == 2
    assert out["text_chars"] > 50
    assert set(out) == {"verdict", "open_loans", "loans", "unmatched_closers", "entries", "method", "note", "text_chars"}


def _never_post(*args, **kwargs):
    raise AssertionError("a test called a real AI provider")


@pytest.fixture
def ai_on(monkeypatch):
    monkeypatch.setenv("EC_USE_AI", "true")
    for name in loans.PROVIDER_KEYS.values():
        monkeypatch.delenv(name, raising=False)
    for module in ("post", "claude_generate", "gemini_generate", "groq_generate"):
        monkeypatch.setattr(sys.modules[f"services.ec_loans.{module}"], "_post", _never_post)


def test_analyse_ai_on_without_keys_falls_back(ec_pdf, ai_on):
    out = loans.analyse(ec_pdf)
    assert out["method"] == "rules"
    assert out["note"] == "EC_USE_AI is on but no AI key is set (ANTHROPIC_API_KEY / GEMINI_API_KEY / GROQ_API_KEY); used rules."


def test_analyse_falls_back_to_rules_when_the_ai_reply_is_not_json(ec_pdf, ai_on, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setenv("AI_ORDER", "claude")
    monkeypatch.setitem(sys.modules["services.ec_loans.analyse"].READERS, "claude",
                        lambda text, key: (loans._json_from('{"entries": [oops]}'), "test-model"))
    out = loans.analyse(ec_pdf)
    assert out["method"] == "rules" and out["open_loans"] == 1
    assert out["note"].startswith("AI unavailable (Claude: The AI reply was not valid JSON.)")


def test_unmatched_closer_is_not_hidden_by_a_longer_document_number():
    out = loans.find_loans([{"doc_no": "5/2001", "nature": "mortgage", "refers_to": []},
                            {"doc_no": "11/2010", "nature": "release", "refers_to": ["5/2001"]},
                            {"doc_no": "1/2010", "nature": "receipt", "refers_to": ["99/1999"]}])
    assert out["unmatched_closers"] == ["1/2010"]


def test_date_matching_handles_undated_documents():
    out = loans.find_loans([{"doc_no": "5/2001", "nature": "mortgage", "refers_to": []},
                            {"doc_no": "LOAN-A", "nature": "mortgage", "refers_to": []},
                            {"doc_no": "R-1", "nature": "receipt", "refers_to": []},
                            {"doc_no": "9/2010", "nature": "receipt", "refers_to": []}])
    status = {l["doc_no"]: l["closed_by"] for l in out["loans"]}
    assert status == {"5/2001": ["R-1 (matched by date)"], "LOAN-A": []}
    assert out["unmatched_closers"] == ["9/2010"]


def test_verdicts():
    assert loans.find_loans([])["verdict"] == "No documents could be read from this EC."
    sale = [{"doc_no": "1/2000", "nature": "sale deed", "refers_to": []}]
    assert loans.find_loans(sale)["verdict"] == "No loan (mortgage) documents in this EC."
    closed = [{"doc_no": "5/2001", "nature": "mortgage", "refers_to": []},
              {"doc_no": "6/2002", "nature": "release", "refers_to": ["5/2001"]}]
    assert loans.find_loans(closed)["verdict"] == "All loans in this EC have a matching receipt/release."


def test_unmatched_receipt_is_listed():
    out = loans.find_loans([{"doc_no": "9/2010", "nature": "receipt", "refers_to": ["1/1999"]}])
    assert out["unmatched_closers"] == ["9/2010"] and out["open_loans"] == 0


def test_missing_and_unreadable_pdf(tmp_path):
    from core.errors import FetchError

    with pytest.raises(FetchError) as e:
        loans.analyse(str(tmp_path / "nope.pdf"))
    assert e.value.status_code == 404
    blank = tmp_path / "blank.pdf"
    blank.write_bytes(make_pdf(["x"]))
    with pytest.raises(FetchError) as e:
        loans.analyse(str(blank))
    assert e.value.status_code == 422


def test_json_from_ai_reply():
    reply = '{"entries":[{"doc_no":"12/2001","nature":"Mortgage","refers_to":"see 5/1999"},{"nature":"x"}]}'
    out = loans._json_from(reply)
    assert out == [{"doc_no": "12/2001", "date": "", "nature": "Mortgage", "executant": "", "claimant": "",
                    "amount": "", "refers_to": ["5/1999"]}]
