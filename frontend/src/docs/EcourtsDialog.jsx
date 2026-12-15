// Court cases by party name on services.ecourts.gov.in (district courts). The person picks the court complex,
// the name, the registration year and the status, and types the captcha; each search needs a new captcha.
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { fmtWhen } from "../lib/format.js";
import { isMultiState, subdistrictWord } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import { Modal, useDocStatus, DocStatus } from "./Modal.jsx";
import { ParcelLine, checkFetcher } from "./shared.jsx";
import { ecourtsFact, partyCandidates, startBody } from "./ecourtsLogic.js";
import EcourtsResult from "./EcourtsResult.jsx";

const STATUSES = ["Pending", "Disposed", "Both"];
const capSrc = (b64) => "data:image/png;base64," + b64;

export default function EcourtsDialog() {
  const [p] = useState(() => useStore.getState().parcel);
  const st = useDocStatus();
  const [phase, setPhase] = useState("opening"); // opening -> ready | failed
  const [info, setInfo] = useState(null); // {district, complexes, parties}
  const [complex, setComplex] = useState("");
  const [name, setName] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [status, setStatus] = useState("Pending");
  const [cap, setCap] = useState({ img: "", n: 0 });
  const [capText, setCapText] = useState("");
  const [result, setResult] = useState(null);
  const sid = useRef(null);
  const alive = useRef(false);
  const started = useRef(false);
  const capInput = useRef(null);

  const showCap = (img) => {
    setCap((c) => ({ img, n: c.n + 1 }));
    setCapText("");
  };
  useEffect(() => {
    if (cap.n) capInput.current?.focus();
  }, [cap.n]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (sid.current) api("/api/docs/ecourts/close", { session_id: sid.current }).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in development
    started.current = true;
    if (!p) {
      useStore.getState().closeDialog();
      return;
    }
    (async () => {
      try {
        await checkFetcher();
        const s = useStore.getState();
        const parties = partyCandidates(s.getFacts(p));
        const stHint = p.state || (isMultiState(s.meta) ? "" : s.meta?.state || "");
        const r = await api("/api/docs/ecourts/start", startBody(p, parties, stHint));
        if (!alive.current) return;
        sid.current = r.session_id;
        setInfo({
          district: r.district,
          complexes: r.complexes,
          parties: r.parties || [],
        });
        setComplex(r.complex);
        setName(r.parties?.find((x) => x.search_term)?.search_term || "");
        showCap(r.captcha_image_base64);
        setPhase("ready");
      } catch (e) {
        if (!alive.current) return;
        setPhase("failed");
        st.err(e.message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const newCaptcha = async (value = complex) => {
    st.busy("Getting a captcha from eCourts…");
    try {
      const r = await api("/api/docs/ecourts/captcha", {
        session_id: sid.current,
        complex: value,
      });
      if (!alive.current) return;
      showCap(r.captcha_image_base64);
      st.clear();
    } catch (e) {
      if (alive.current) st.err(e.message);
    }
  };

  const onComplex = (value) => {
    setComplex(value);
    newCaptcha(value);
  };

  const onSearch = async () => {
    if (!capText.trim()) return st.err("Type the captcha shown.");
    st.busy("Searching eCourts…");
    try {
      const r = await api("/api/docs/ecourts/search", {
        session_id: sid.current,
        complex,
        party_name: name,
        year,
        case_status: status,
        captcha_text: capText.trim(),
        parties: info.parties.map(({ name: n, father, source }) => ({
          name: n,
          father,
          source,
        })),
      });
      if (!alive.current) return;
      showCap(r.captcha_image_base64);
      if (r.status === "captcha_wrong") return st.err(r.message);
      const s = useStore.getState();
      s.setFact(p, "ecourts", ecourtsFact(s.getFacts(p).ecourts, r.search));
      setResult(r.search);
      st.ok(`Searched on services.ecourts.gov.in · ${fmtWhen(r.search.fetched_at)}`);
    } catch (e) {
      if (alive.current) st.err(e.message);
    }
  };

  const meta = useStore((s) => s.meta);
  if (!p) return null;

  return (
    <Modal title="Court cases (eCourts)" busy={st.isBusy} wide>
      <ParcelLine p={p} />
      <div className="dhint">
        Searches the district and {subdistrictWord(meta, p)} court records on eCourts by party name. Each search covers one name, one
        registration year and one court complex, and needs its own captcha.
      </div>
      {phase === "opening" && (
        <div className="drow">
          <span className="spin" aria-hidden="true" /> Opening services.ecourts.gov.in…
        </div>
      )}
      {phase === "ready" && (
        <div className="ecform">
          <label htmlFor="ecxComplex">Court complex</label>
          <select id="ecxComplex" value={complex} onChange={(e) => onComplex(e.target.value)}>
            {info.complexes.map((c) => (
              <option key={c.value} value={c.value} disabled={c.needs_establishment}>
                {c.name}
              </option>
            ))}
          </select>
          {info.parties.length > 0 && (
            <>
              <label htmlFor="ecxParty">Party from the records</label>
              <select
                id="ecxParty"
                value=""
                onChange={(e) => e.target.value && setName(info.parties[e.target.value].search_term)}
              >
                <option value="">Choose a name</option>
                {info.parties.map((x, i) => (
                  <option key={x.source + x.name} value={String(i)} disabled={!x.search_term}>
                    {x.name} ({x.source})
                  </option>
                ))}
              </select>
            </>
          )}
          <label htmlFor="ecxName">Name to search</label>
          <input id="ecxName" type="text" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          <label htmlFor="ecxYear">Registration year</label>
          <input
            id="ecxYear"
            type="text"
            inputMode="numeric"
            maxLength={4}
            style={{ width: 80 }}
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
          />
          <span>Case status</span>
          <span>
            {STATUSES.map((v) => (
              <label key={v} style={{ marginRight: 12 }}>
                <input type="radio" name="ecxStatus" checked={status === v} onChange={() => setStatus(v)} /> {v}
              </label>
            ))}
          </span>
          <span>Captcha</span>
          <span className="drow">
            {cap.img && <img id="ecxCap" alt="Captcha image" src={capSrc(cap.img)} style={{ height: 44 }} />}{" "}
            <input
              id="ecxCapTxt"
              ref={capInput}
              type="text"
              autoComplete="off"
              maxLength={6}
              style={{ width: 110 }}
              aria-label="Captcha"
              value={capText}
              onChange={(e) => setCapText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearch()}
            />{" "}
            <button type="button" className="dbtn" id="ecxGo" onClick={onSearch}>
              Search
            </button>{" "}
            <button type="button" className="linkbtn dhint" onClick={() => newCaptcha()}>
              New captcha
            </button>
          </span>
        </div>
      )}
      <DocStatus status={st} />
      <div id="ecxResult">{result && <EcourtsResult s={result} />}</div>
    </Modal>
  );
}
