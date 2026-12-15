import { ADVERSE, STATUS_CLASS, STATUS_TEXT } from "../logic/checkStatus.js";
import { landChips } from "../logic/landClass.js";

// Section 22-A restricted-land types, each with its status and the record it was read from.
export function LandChips({ C }) {
  return (
    <div className="chips" aria-label="Restricted land types">
      {landChips(C).map((c) => (
        <div className={`chip ${STATUS_CLASS[c.status]}`} key={c.id}>
          <b>{c.label}</b>
          <span>
            {c.status === ADVERSE ? "Found" : STATUS_TEXT[c.status]} · {c.source}
          </span>
        </div>
      ))}
    </div>
  );
}
