// Sub-division for the records: the map value, one from today's eservices list, or one typed in.
import { useEffect, useRef, useState } from "react";
import { useFacts, useStore } from "../store/useStore.js";
import { plotIsAP } from "../lib/stateConfig.js";
import { checkEservices } from "../components/surveyNotice.js";
import { SNAPSHOT_YEARS } from "../lib/dataSource.js";
import { forgetSub, rememberSub, sameSub } from "../lib/subdiv.js";
import { ENTRY_HINT, isSub, normaliseSub, pickerNote } from "./subdivPick.js";

export default function SubdivPicker({ p }) {
  const meta = useStore((s) => s.meta);
  const ap = plotIsAP(p, meta);
  const used = useFacts(p).subdiv_used || p.subdiv || "";
  const [live, setLive] = useState(null);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState("");
  const asked = useRef(0);

  useEffect(() => {
    asked.current++;
    setLive(null);
    setDraft("");
    setErr("");
  }, [p.id]);

  const list = async () => {
    const mine = ++asked.current;
    setLive({ state: "loading" });
    const r = await checkEservices(p.rev_codes, p.survey_no);
    if (mine === asked.current) setLive(r);
  };
  const enter = (e) => {
    e.preventDefault();
    const v = normaliseSub(draft);
    if (!isSub(v)) return setErr(ENTRY_HINT);
    setErr("");
    setDraft("");
    rememberSub(p, v);
  };

  const changed = used && !sameSub(used, p.subdiv);
  const note = pickerNote(p.survey_no, used, live);
  const listed = live?.state === "ok" ? live.subdivisions || [] : [];

  return (
    <div className="row sd" id="subdivPicker">
      <b>Sub-division for records</b>{" "}
      <span className="sd-now">
        {p.survey_no}
        {used ? "/" + used : ""}
      </span>
      {changed && (
        <button type="button" className="sd-reset" onClick={() => forgetSub(p)}>
          Use map value{p.subdiv ? ` (${p.subdiv})` : ""}
        </button>
      )}
      <p className="sd-help">
        {ap
          ? "1-B / Adangal and EC records are searched with this number."
          : "Patta, FMB, A-Register, EC and guideline value are fetched for this number."}
        {changed ? ` The map shows ${p.survey_no}${p.subdiv ? "/" + p.subdiv : ""} from the ${SNAPSHOT_YEARS} snapshot.` : ""}
      </p>
      {!ap && (
        <div className="sd-list" aria-live="polite">
          {!listed.length && (
            <button type="button" className="sd-check" onClick={list} disabled={live?.state === "loading"}>
              Current list from eservices
            </button>
          )}
          {listed.map((c) => (
            <button
              type="button"
              key={c}
              className={sameSub(c, used) ? "on" : ""}
              aria-pressed={sameSub(c, used)}
              onClick={() => rememberSub(p, c)}
            >
              {p.survey_no}/{c}
            </button>
          ))}
        </div>
      )}
      <form className="sd-enter" onSubmit={enter}>
        <label htmlFor="sdInput">Not listed? Enter it</label>
        <input
          id="sdInput"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. 2B"
          maxLength={20}
          autoComplete="off"
          aria-invalid={!!err}
          aria-describedby={err ? "sdErr" : undefined}
        />
        <button type="submit">Use</button>
      </form>
      {err && (
        <p className="sd-note confirm" id="sdErr" role="alert">
          {err}
        </p>
      )}
      {note.text && <p className={`sd-note ${note.tone}`}>{note.text}</p>}
    </div>
  );
}
