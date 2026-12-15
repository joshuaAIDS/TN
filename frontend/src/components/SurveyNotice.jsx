// Shown under the search box when the survey asked for is newer than the map snapshot.
import { useEffect, useState } from "react";
import { checkEservices, liveLine, parentNotice, sourceLine } from "./surveyNotice.js";

export default function SurveyNotice({ parcel, onClose }) {
  const [live, setLive] = useState({ state: "loading" });
  useEffect(() => {
    let current = true;
    setLive({ state: "loading" });
    checkEservices(parcel.rev_codes, parcel.requested).then((r) => current && setLive(r));
    return () => {
      current = false;
    };
  }, [parcel]);
  const line = liveLine(parcel.requested, live);
  return (
    <div className="survey-notice" role="status">
      <button type="button" className="close" aria-label="Dismiss" onClick={onClose}>
        ×
      </button>
      <p>{parentNotice(parcel)}</p>
      {line && <p className="live">{line}</p>}
      {live.state === "ok" && <small>{sourceLine(live)}</small>}
    </div>
  );
}
