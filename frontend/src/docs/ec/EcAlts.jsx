// "Other possible matches": each one selects that zone, district, SRO and village instead.
import { Fragment } from "react";

export default function EcAlts({ alts, onPick }) {
  return (
    <div id="eAlt">
      {alts.length > 0 && (
        <div className="dhint">
          Other possible matches:{" "}
          {alts.map((m, i) => (
            <Fragment key={i}>
              {i > 0 && " · "}
              <button type="button" className="linkbtn ealt" onClick={() => onPick(m)}>
                {m.village} · {m.sro} SRO
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
