// Result blocks of the TNGIS GI Viewer, guideline value and Waqf dialogs.
import { Fragment } from "react";
import { TONE } from "../lib/status.js";
import { useStore } from "../store/useStore.js";
import { docLabel } from "../lib/download.js";
import { fileUrl } from "./tngisLogic.js";
import SaveButton from "./parts/SaveButton.jsx";

const openGuidelineDialog = () => useStore.getState().openDialog("guideline", {});

/** `p` (the plot) names the downloaded files */
export function TngisResult({ r, p }) {
  const i = r.info || {};
  const plot = { ...p, subdiv: i.subdiv && i.subdiv !== "-" ? i.subdiv : p?.subdiv };
  const rows = [
    ["ULPIN", i.ulpin],
    ["Survey / sub-division", (i.survey || "") + (i.subdiv ? " / " + i.subdiv : "")],
    ["Village", (i.village || "") + (i.village_ta ? " · " + i.village_ta : "")],
    ["Village LGD code", i.lgd],
  ].filter((x) => x[1]);
  const ow = r.owners || [];
  const details = r.land_details_rows || [];
  const fac = Object.entries(r.facilities || {}).filter(([, v]) => v.length);
  return (
    <>
      <table className="dtab">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th>{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {i.survey_mismatch && (
        <div className="dstatus">
          <span className="derr">
            The GI Viewer opened survey {i.survey}, not the one on the map. Check that this is the right plot.
          </span>
        </div>
      )}
      {ow.length ? (
        <table className="dtab">
          <tbody>
            {ow.map((rw, n) => (
              <tr key={n}>
                {rw.map((c, k) => (n === 0 ? <th key={k}>{c}</th> : <td key={k}>{c}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        r.patta_error && <div className="dhint">{r.patta_error}</div>
      )}
      {details.length > 0 && (
        <table className="dtab">
          <tbody>
            {details.map((rw, n) => (
              <tr key={n}>
                {rw.map((c, k) => (
                  <td key={k}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {r.guideline_text ? (
        <div className="dhint">
          <b>Guideline value:</b> {r.guideline_text.replace(/\s+/g, " ").slice(0, 300)}
        </div>
      ) : (
        r.guideline_error && (
          <div className="dhint">
            Guideline value: {r.guideline_error}{" "}
            <button type="button" className="linkbtn" onClick={openGuidelineDialog}>
              Get it from tnreginet instead
            </button>
          </div>
        )
      )}
      {r.guideline_file && (
        <a className="dbtn link" href={fileUrl(r.guideline_file)} target="_blank" rel="noreferrer">
          Guideline value (file)
        </a>
      )}
      {fac.length ? (
        <details open>
          <summary>
            Nearby government facilities ({fac.length} {fac.length === 1 ? "category" : "categories"},{" "}
            {fac.reduce((n, [, v]) => n + v.length, 0)} places)
          </summary>
          <table className="dtab">
            <tbody>
              {fac.map(([k, v]) => (
                <tr key={k}>
                  <th>{k}</th>
                  <td>
                    {v.map((x, n) => (
                      <Fragment key={n}>
                        {n > 0 && <br />}
                        {n + 1}. {x.name} · <b>{x.km} km</b>
                      </Fragment>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : (
        r.facilities_error && <div className="dhint">{r.facilities_error}</div>
      )}
      <div className="ecbtns">
        {r.patta_view && (
          <>
            <SaveButton url={fileUrl(r.patta_view)} label={docLabel("Patta", plot)}>
              Download Patta / Chitta
            </SaveButton>
            <a className="dbtn link" href={fileUrl(r.patta_view)} target="_blank" rel="noreferrer">
              Open in new tab
            </a>
          </>
        )}
        {r.fmb && (
          <SaveButton url={fileUrl(r.fmb)} label={docLabel("FMB sketch", plot)} className="dbtn link">
            Download FMB sketch
          </SaveButton>
        )}
      </div>
      <div className="dhint">
        Owner details are shown for this request only. Confirm them against the official extract before acting.
      </div>
    </>
  );
}

export function GuidelineResult({ r }) {
  if (!r || r.status !== "success") return <div className="dhint">{r?.message || "No guideline value found."}</div>;
  const b = r.best || {};
  const rows = r.rows || [];
  return (
    <>
      <table className="dtab">
        <tbody>
          <tr>
            <th>Survey / sub-div</th>
            <td>
              {b.survey}
              {!r.exact_subdiv && (
                <>
                  {" "}
                  <small>(closest row; the sub-division is not listed separately)</small>
                </>
              )}
            </td>
          </tr>
          <tr>
            <th>Guideline value</th>
            <td>
              {b.value_british}
              {b.value_metric ? " · " + b.value_metric : ""}
            </td>
          </tr>
          <tr>
            <th>Land classification</th>
            <td>{b.classification}</td>
          </tr>
          <tr>
            <th>Effective from</th>
            <td>{b.effective_from}</td>
          </tr>
          <tr>
            <th>Registration office</th>
            <td>
              {r.place?.sro} SRO · {r.place?.reg_village}
            </td>
          </tr>
        </tbody>
      </table>
      {rows.length > 1 && (
        <details>
          <summary>
            All {rows.length} rows for survey {b.survey?.split("/")[0]}
          </summary>
          <table className="dtab">
            <tbody>
              {rows.map((x, n) => (
                <tr key={n}>
                  <td>{x.survey}</td>
                  <td>{x.value_british}</td>
                  <td>{x.classification}</td>
                  <td>{x.effective_from}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}

function InstitutionTable({ list, heading, idKey, nameKey, nameEnKey }) {
  return (
    <table className="dtab">
      <tbody>
        <tr>
          <th>{heading}</th>
          <th>Village / town</th>
          <th>Survey</th>
          <th>Extent</th>
          <th></th>
        </tr>
        {(list || []).map((m, n) => (
          <tr key={n}>
            <td>
              {m[nameEnKey] || m[nameKey]}
              <br />
              <small>ID {m[idKey]}</small>
            </td>
            <td>{m.village || m.town}</td>
            <td>
              {m.survey}
              {m.subdiv ? "/" + m.subdiv : ""}
            </td>
            <td>{m.extent}</td>
            <td>{m.why || ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function InstitutionResult({
  r,
  kindLabel,
  listLabel,
  foundStatus,
  foundHeadline,
  foundNote,
  confirmHeadline,
  clearHeadline,
  scopeOverride,
  heading,
  idKey,
  nameKey,
  nameEnKey,
}) {
  const scope =
    scopeOverride ||
    `${r.institutions_checked} of ${r.institutions_found} ${kindLabel} ${r.institutions_found === 1 ? "institution" : "institutions"} in this ${r.scope} checked, ${r.land_rows_read} land entries read`;
  if (r.status === foundStatus)
    return (
      <>
        <div className={`loanbox ${TONE.adverse}`}>
          <b>{foundHeadline}</b>
          <div className="m">{scope}. {foundNote}</div>
        </div>
        <InstitutionTable list={r.matches} heading={heading} idKey={idKey} nameKey={nameKey} nameEnKey={nameEnKey} />
      </>
    );
  if (r.status === "check")
    return (
      <>
        <div className={`loanbox ${TONE.confirm}`}>
          <b>{confirmHeadline || `Possible match: confirm with ${kindLabel}`}</b>
          <div className="m">{scope}.</div>
        </div>
        <InstitutionTable list={r.check} heading={heading} idKey={idKey} nameKey={nameKey} nameEnKey={nameEnKey} />
      </>
    );
  return (
    <div className={`loanbox ${TONE.clear}`}>
      <b>{clearHeadline || `Not in the ${listLabel}`}</b>
      <div className="m">
        {scope}. No entry for survey {r.searched?.survey_no} in {r.searched?.village}.
        {r.capped ? " The list was long, so only the first institutions were checked." : ""}
      </div>
    </div>
  );
}

export function WaqfResult({ r }) {
  return (
    <InstitutionResult
      r={r}
      kindLabel="Waqf"
      listLabel="Waqf Lands List"
      foundStatus="waqf"
      foundHeadline="This survey is listed as Waqf land"
      foundNote="Waqf land cannot be sold; confirm with the Waqf Board."
      heading="Waqf institution"
      idKey="waqf_id"
      nameKey="waqf_name"
      nameEnKey="waqf_name_en"
    />
  );
}

export function HrceResult({ r }) {
  const ap = r.state === "AP";
  if (ap) {
    const scope = `${r.institutions_found} temple ${r.institutions_found === 1 ? "entry" : "entries"} and ${r.land_rows_read} Section 22-A rows read in ${r.resolved?.village || r.searched?.village}`;
    return (
      <InstitutionResult
        r={r}
        kindLabel="temple / Section 22-A"
        listLabel="IGRS AP Temple / Section 22-A list"
        foundStatus="hrce"
        foundHeadline="This survey is listed as Temple land"
        foundNote="Temple land is prohibited from private registration under Section 22-A."
        confirmHeadline="Not temple-listed — Section 22-A prohibited entry found"
        clearHeadline="Not in the Temple / Section 22-A list"
        scopeOverride={scope}
        heading="Holder / authority"
        idKey="temple_id"
        nameKey="temple_name"
        nameEnKey="temple_name_en"
      />
    );
  }
  return (
    <InstitutionResult
      r={r}
      kindLabel="HR&CE temple"
      listLabel="HR&CE Temple Lands Register"
      foundStatus="hrce"
      foundHeadline="This survey is listed as HR&CE temple land"
      foundNote="HR&CE temple land cannot be bought privately without statutory sanction."
      heading="Temple"
      idKey="temple_id"
      nameKey="temple_name"
      nameEnKey="temple_name_en"
    />
  );
}
