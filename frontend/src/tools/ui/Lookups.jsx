// Find your SRO, find the property owner (Patta), and the glossary.
import { useEffect, useRef, useState } from "react";
import { api, enc } from "../../lib/api.js";
import { DS } from "../../lib/dataSource.js";
import { isAP, isMultiState, plotIsAP } from "../../lib/stateConfig.js";
import { useStore } from "../../store/useStore.js";
import { goTo } from "../../map/navigation.js";
import { GLOSSARY, GROUPS, searchGlossary } from "../glossary.js";
import { sroRows } from "../sro.js";

// ---------------------------------------------------------------- find your SRO

export function FindSro() {
  const parcel = useStore((s) => s.parcel);
  const meta = useStore((s) => s.meta);
  const multi = isMultiState(meta);
  const [stPick, setStPick] = useState(() => (plotIsAP(parcel, meta) ? "AP" : "TN"));
  const ap = multi ? stPick === "AP" : isAP(meta);
  const [village, setVillage] = useState(parcel?.village || "");
  const [district, setDistrict] = useState(parcel?.district || "");
  const [res, setRes] = useState(null); // {rows, indexed, apSros?} | {error}
  const [busy, setBusy] = useState(false);

  const search = async (e) => {
    e?.preventDefault();
    const q = village.trim() || district.trim();
    if (!ap && village.trim().length < 3) return setRes({ error: "Type at least 3 letters of the village name." });
    if (ap && q.length < 2) return setRes({ error: "Type at least 2 letters of the SRO, mandal or district name." });
    setBusy(true);
    try {
      if (ap) {
        const r = await api(`/api/docs/ap/sros?q=${enc(q)}&district=${enc(district.trim())}&limit=50`);
        setRes({ apSros: r.sros || [], total: r.total || 0 });
      } else {
        const r = await DS.findSro(village.trim(), district.trim());
        setRes({ rows: sroRows(r), indexed: r.indexed_villages });
      }
    } catch (err) {
      setRes({ error: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={search}>
      {multi && (
        <div className="tl-seg" role="radiogroup" aria-label="State">
          <label className="inl">
            <input type="radio" name="sroSt" checked={!ap} onChange={() => { setStPick("TN"); setRes(null); }} /> Tamil Nadu
          </label>
          <label className="inl">
            <input type="radio" name="sroSt" checked={ap} onChange={() => { setStPick("AP"); setRes(null); }} /> Andhra Pradesh
          </label>
        </div>
      )}
      <div className="dhint">
        {ap
          ? "Search Andhra Pradesh Sub-Registrar Offices (SROs) by name or code, or check registration.ap.gov.in/igrs/findSRO."
          : "The Sub-Registrar's Office (SRO) where documents for a village are registered and its EC is issued. The registration district can differ from the revenue district."}
      </div>
      <div className="tl-row">
        <label htmlFor="sroVillage">
          {ap ? "SRO / Mandal / Town" : "Village"}
          <input id="sroVillage" value={village} onChange={(e) => setVillage(e.target.value)} autoFocus />
        </label>
        <label htmlFor="sroDistrict">
          District (helps when names repeat)
          <input id="sroDistrict" value={district} onChange={(e) => setDistrict(e.target.value)} />
        </label>
      </div>
      <button type="submit" className="dbtn" id="sroGo" disabled={busy}>
        {busy ? "Searching…" : "Find SRO"}
      </button>
      {res?.error && <div className="derr">{res.error}</div>}
      {res?.apSros &&
        (res.apSros.length ? (
          <table className="dtab tl-res" id="sroRes">
            <tbody>
              <tr>
                <th>SRO</th>
                <th>Code</th>
              </tr>
              {res.apSros.map((r) => (
                <tr key={r.code || r.label}>
                  <td>
                    <b>{r.name}</b>
                  </td>
                  <td>{r.code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="dhint" id="sroNone">
            No matching SRO in the {res.total || 297} AP SROs loaded. Try another spelling, or use{" "}
            <a href="https://registration.ap.gov.in/igrs/findSRO" target="_blank" rel="noreferrer">
              registration.ap.gov.in/igrs/findSRO
            </a>
            .
          </div>
        ))}
      {res?.rows &&
        (res.rows.length ? (
          <table className="dtab tl-res" id="sroRes">
            <tbody>
              <tr>
                <th>Village</th>
                <th>SRO</th>
                <th>Registration district</th>
                <th>Zone</th>
              </tr>
              {res.rows.map((r) => (
                <tr key={r.key} className={r.best ? "tl-best" : ""}>
                  <td>{r.village}</td>
                  <td>
                    <b>{r.sro}</b>
                  </td>
                  <td>{r.district}</td>
                  <td>{r.zone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="dhint" id="sroNone">
            No village with that name in the {res.indexed ? res.indexed.toLocaleString("en-IN") + " " : ""}villages
            loaded from TNREGINET so far. Check the spelling, or search the EC form on tnreginet.gov.in.
          </div>
        ))}
      {res?.rows?.length > 1 && (
        <div className="dhint">Several villages share this name; the highlighted row is the closest match for the district.</div>
      )}
    </form>
  );
}

// ---------------------------------------------------------------- find the property owner

export function FindOwner() {
  const parcel = useStore((s) => s.parcel);
  const meta = useStore((s) => s.meta);
  const ap = isAP(meta);
  const multi = isMultiState(meta);
  const [text, setText] = useState("");
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(null);
  const [survey, setSurvey] = useState("");
  const [msg, setMsg] = useState("");
  const seq = useRef(0);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const openPatta = (target = parcel) => {
    const targetAp = plotIsAP(target || sel, meta);
    useStore.getState().openDialog(targetAp ? "apPortal" : "eservices", targetAp ? { tab: "meebhoomi" } : { kind: "patta" });
  };

  const onVillage = (v) => {
    setText(v);
    setSel(null);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const id = ++seq.current;
      if (v.trim().length < 2) return setList(null);
      try {
        const r = await DS.searchVillages(v.trim());
        if (id === seq.current) setList(r);
      } catch {
        if (id === seq.current) setList(null);
      }
    }, 200);
  };

  const find = async (e) => {
    e.preventDefault();
    if (!sel) return setMsg("Choose the village from the list.");
    if (!survey.trim()) return setMsg("Enter the survey number.");
    setMsg("Finding the plot…");
    const p = await goTo(sel.code, survey.trim());
    if (!p) return setMsg(`Survey ${survey.trim()} was not found in ${sel.name}.`);
    openPatta(p);
  };

  return (
    <>
      <div className="dhint">
        {multi
          ? "Search any village in Tamil Nadu (Patta on eservices) or Andhra Pradesh (1-B / Adangal on Meebhoomi)."
          : ap
            ? "The owner's name is read from Meebhoomi 1-B / Adangal on meebhoomi.ap.gov.in (Revenue Department). Use the portal helper or upload your downloaded extract."
            : "The owner's name is read from the Patta on eservices.tn.gov.in (the Revenue Department), with an OTP sent to your mobile. Owner details are shown for this request only."}
      </div>
      {parcel && (
        <div className="tl-plot" id="ownSelected">
          Selected plot: survey <b>{parcel.survey_no}</b>, {parcel.village}
          <button type="button" className="dbtn" id="ownUseSelected" onClick={() => openPatta(parcel)}>
            Find the owner of this plot
          </button>
        </div>
      )}
      <form onSubmit={find} autoComplete="off">
        <div className="tl-row">
          <label htmlFor="ownVillage">
            {parcel ? "Or another village" : "Village"}
            <input id="ownVillage" value={text} onChange={(e) => onVillage(e.target.value)} />
          </label>
          <label htmlFor="ownSurvey">
            Survey number
            <input id="ownSurvey" value={survey} onChange={(e) => setSurvey(e.target.value)} />
          </label>
        </div>
        {list && !sel && (
          <div className="tl-list" id="ownList">
            {list.length ? (
              list.slice(0, 8).map((v) => (
                <button
                  type="button"
                  key={v.code}
                  onClick={() => {
                    setSel(v);
                    setText(v.name);
                    setList(null);
                  }}
                >
                  {v.name} <small>· {v.taluk}{v.district ? ", " + v.district : ""}</small>
                </button>
              ))
            ) : (
              <small>No village found</small>
            )}
          </div>
        )}
        <button type="submit" className="dbtn" id="ownGo">
          Find the owner
        </button>
      </form>
      {msg && <div className="dhint" id="ownMsg">{msg}</div>}
    </>
  );
}

// ---------------------------------------------------------------- glossary

export function Glossary() {
  const [q, setQ] = useState("");
  const hits = searchGlossary(q);
  const groups = q ? [null] : GROUPS;
  return (
    <>
      <label htmlFor="glQ">
        Search {GLOSSARY.length} words (English, Tamil or AP terms)
        <input id="glQ" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. patta, 1-B, poramboke, பட்டா" autoFocus />
      </label>
      <div className="tl-gloss" id="glList">
        {groups.map((g) => {
          const rows = g ? hits.filter((h) => h.group === g) : hits;
          if (!rows.length) return null;
          return (
            <section key={g || "hits"}>
              {g && <h4>{g}</h4>}
              <dl>
                {rows.map((h) => (
                  <div key={h.term} data-term={h.term}>
                    <dt>
                      {h.term} {h.tamil && <span lang="ta">{h.tamil}</span>}
                    </dt>
                    <dd>
                      {h.meaning}
                      {h.see.length > 0 && <small> See also: {h.see.join(", ")}.</small>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
        {!hits.length && <div className="dhint">No word matches “{q}”.</div>}
      </div>
    </>
  );
}
