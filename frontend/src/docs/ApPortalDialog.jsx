// Andhra Pradesh portal helper dialog: IGRS AP EC Search, Meebhoomi (1-B / Adangal / FMB), Market Value & 22-A.
import { useEffect, useRef, useState } from "react";
import { api, enc } from "../lib/api.js";
import { useStore } from "../store/useStore.js";
import { Modal, DocStatus, useDocStatus } from "./Modal.jsx";
import { ParcelLine, ReportButton } from "./shared.jsx";

const AP_LINKS = {
  ec_search: "https://registration.ec.ap.gov.in/ecSearch",
  signed_ec: "https://cardprimme.rs.ap.gov.in/PDE/ECLoginPage",
  meebhoomi: "https://meebhoomi.ap.gov.in/",
  mv_guidelines: "https://registration.ap.gov.in/igrs/values-rates/mvGuidelines",
  mv_assistance: "https://cardprimme.rs.ap.gov.in/PDE",
  duty_calculator: "https://registration.ap.gov.in/igrs/DutyFeeCalculator/Property",
  find_sro: "https://registration.ap.gov.in/igrs/findSRO",
};

export default function ApPortalDialog({ tab = "ec" }) {
  const p = useStore((s) => s.parcel);
  const st = useDocStatus();
  const [active, setActive] = useState(tab);
  const [sros, setSros] = useState([]);
  const [sroQuery, setSroQuery] = useState("");
  const [sro, setSro] = useState("");
  const [docNo, setDocNo] = useState("");
  const [year, setYear] = useState("2024");
  const [capImg, setCapImg] = useState("");
  const [capTxt, setCapTxt] = useState("");
  const [ecRes, setEcRes] = useState(null);
  const [copied, setCopied] = useState(false);
  const sid = useRef(null);

  useEffect(() => {
    const q = p ? p.taluk || p.district || "" : "";
    const d = p?.district || "";
    setSroQuery(q);
    api(`/api/docs/ap/sros?q=${enc(q)}&district=${enc(d)}&limit=100`)
      .then((r) => {
        const list = r?.sros || [];
        setSros(list);
        if (list.length) setSro(list[0].label);
      })
      .catch(() => {});
  }, [p]);

  const filterSros = async (q) => {
    setSroQuery(q);
    try {
      const r = await api(`/api/docs/ap/sros?q=${enc(q)}&limit=300`);
      const list = r?.sros || [];
      setSros(list);
      if (list.length && !list.some((x) => x.label === sro)) setSro(list[0].label);
    } catch {
      /* fetcher may be offline; links below still work */
    }
  };

  const startEc = async () => {
    if (!sro || !docNo.trim() || !year.trim()) return st.err("Choose an SRO and enter document number and year.");
    st.busy("Opening registration.ec.ap.gov.in/ecSearch…");
    setEcRes(null);
    try {
      const r = await api("/api/docs/ap/ec-start", { sro, doc_no: docNo.trim(), year: year.trim() });
      sid.current = r.session_id;
      setCapImg(`data:image/png;base64,${r.captcha_image_base64}`);
      setCapTxt("");
      st.clear();
    } catch (e) {
      st.err(e.message);
    }
  };

  const submitEc = async () => {
    if (!capTxt.trim()) return st.err("Type the captcha shown.");
    st.busy("Searching IGRS AP e-Encumbrance…");
    try {
      const r = await api("/api/docs/ap/ec-submit", { session_id: sid.current, captcha_text: capTxt.trim() });
      if (r.status === "captcha_wrong") {
        setCapImg(`data:image/png;base64,${r.captcha_image_base64}`);
        setCapTxt("");
        return st.err(r.message);
      }
      setCapImg("");
      setEcRes(r);
      st.ok(`Fetched from registration.ec.ap.gov.in (${r.sro})`);
    } catch (e) {
      st.err(e.message);
    }
  };

  const copyPlot = async () => {
    const txt = `District: ${p.district} | Mandal: ${p.taluk} | Village: ${p.village} | Survey: ${p.survey_no}${p.subdiv ? "/" + p.subdiv : ""}`;
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <Modal title="Andhra Pradesh land records" busy={st.isBusy} wide>
      {p && <ParcelLine p={p} />}
      <div className="drow" style={{ marginBottom: 8 }}>
        {p && (
          <button type="button" className="dbtn link" onClick={copyPlot}>
            {copied ? "Copied plot details" : "Copy District / Mandal / Village / Survey"}
          </button>
        )}
        <button
          type="button"
          className="dbtn link"
          onClick={() => useStore.getState().openDialog("upload", { fromHeader: !p })}
        >
          Upload downloaded EC / 1-B PDF
        </button>
      </div>

      <div className="tl-seg" role="tablist" style={{ marginBottom: 10 }}>
        <button type="button" className={`dbtn ${active === "ec" ? "" : "link"}`} onClick={() => setActive("ec")}>
          IGRS AP EC
        </button>
        <button
          type="button"
          className={`dbtn ${active === "meebhoomi" ? "" : "link"}`}
          onClick={() => setActive("meebhoomi")}
        >
          Meebhoomi (1-B / Adangal / FMB)
        </button>
        <button type="button" className={`dbtn ${active === "mv" ? "" : "link"}`} onClick={() => setActive("mv")}>
          Market Value & 22-A
        </button>
      </div>

      {active === "ec" && (
        <div>
          <div className="dhint">
            Search IGRS AP e-Encumbrance by SRO, Document No and Year (captcha), or open{" "}
            <a href={AP_LINKS.ec_search} target="_blank" rel="noreferrer">
              registration.ec.ap.gov.in/ecSearch
            </a>{" "}
            /{" "}
            <a href={AP_LINKS.signed_ec} target="_blank" rel="noreferrer">
              Signed EC (CARD Primme)
            </a>{" "}
            for survey-number EC.
          </div>
          <div className="dgrid4" style={{ marginTop: 8 }}>
            <label>
              Filter SRO
              <input value={sroQuery} onChange={(e) => filterSros(e.target.value)} placeholder="e.g. Guntur, Tenali" />
            </label>
            <label>
              AP SRO
              <select value={sro} onChange={(e) => setSro(e.target.value)}>
                {!sros.length && <option value="">Type to search SROs</option>}
                {sros.map((x) => (
                  <option key={x.label} value={x.label}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Document No
              <input value={docNo} onChange={(e) => setDocNo(e.target.value)} placeholder="e.g. 1234" />
            </label>
            <label>
              Reg. Year
              <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="e.g. 2024" />
            </label>
          </div>
          <button type="button" className="dbtn" style={{ marginTop: 8 }} onClick={startEc}>
            Get captcha
          </button>

          {capImg && (
            <div className="drow" style={{ marginTop: 10 }}>
              <img alt="IGRS AP captcha" src={capImg} style={{ border: "1px solid #ccc", padding: 4 }} />
              <label>
                Captcha
                <input value={capTxt} onChange={(e) => setCapTxt(e.target.value)} autoComplete="off" />
              </label>
              <button type="button" className="dbtn" onClick={submitEc}>
                Search EC
              </button>
            </div>
          )}

          <DocStatus status={st} />

          {ecRes && (
            <div style={{ marginTop: 10 }}>
              {ecRes.rows?.length ? (
                <table className="dtab">
                  <tbody>
                    {ecRes.rows.slice(0, 30).map((row, idx) => (
                      <tr key={idx}>
                        {row.map((cell, ci) => (
                          <td key={ci}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{ecRes.summary_text}</pre>
              )}
              {p && (
                <div className="ecbtns" style={{ marginTop: 8 }}>
                  <ReportButton />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {active === "meebhoomi" && (
        <div>
          <div className="dhint">
            Andhra Pradesh <b>1-B (ROR)</b>, <b>Adangal / Pahani</b>, and <b>FMB / LP Map</b> are served on{" "}
            <a href={AP_LINKS.meebhoomi} target="_blank" rel="noreferrer">
              meebhoomi.ap.gov.in
            </a>{" "}
            after Citizen Mobile OTP + captcha login.
          </div>
          <div className="drow" style={{ marginTop: 10 }}>
            <a className="dbtn" href={AP_LINKS.meebhoomi} target="_blank" rel="noreferrer">
              Open Meebhoomi Portal
            </a>
          </div>
        </div>
      )}

      {active === "mv" && (
        <div>
          <div className="dhint">
            Check AP Market Value guidelines, CARD Primme MV Assistance / Prohibited Properties (Section 22-A), and
            official stamp & transfer duty on IGRS AP:
          </div>
          <div className="drow" style={{ marginTop: 10, flexWrap: "wrap", gap: 8 }}>
            <a className="dbtn" href={AP_LINKS.mv_assistance} target="_blank" rel="noreferrer">
              CARD Primme (MV & 22-A)
            </a>
            <a className="dbtn link" href={AP_LINKS.mv_guidelines} target="_blank" rel="noreferrer">
              MV Guidelines
            </a>
            <a className="dbtn link" href={AP_LINKS.duty_calculator} target="_blank" rel="noreferrer">
              IGRS Duty Calculator
            </a>
            <a className="dbtn link" href={AP_LINKS.find_sro} target="_blank" rel="noreferrer">
              Find SRO
            </a>
            <button
              type="button"
              className="dbtn link"
              onClick={() => useStore.getState().openDialog("tools", { tool: "stamp" })}
            >
              Open Stamp Duty Tool (AP rates)
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
