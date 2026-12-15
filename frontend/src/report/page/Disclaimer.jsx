const DISCLAIMER_LINE =
  "Prepared automatically from the public records listed in this report. It has not been reviewed by an advocate and is not a legal opinion.";

// Closing disclaimer and the line saying how the summary paragraph was worded.
export function Disclaimer({ by, state }) {
  const ap = state === "AP";
  return (
    <div className="disc">
      <div className="wm">
        Plot<span className="slash">Choice</span>
      </div>
      <p>
        <b>{DISCLAIMER_LINE}</b>
      </p>
      <ul className="disc-list">
        <li>Government records online can be incomplete or out of date, and a record may have changed since the date shown against it.</li>
        <li>
          {ap
            ? "Map boundaries are indicative. They come from the APSAC cadastral map and can differ from the recorded extent and from the ground."
            : "Map boundaries are indicative. They come from the TNGIS cadastral map (2023–24 snapshot) and can differ from the recorded extent and from the ground."}
        </li>
        <li>Distances are approximate, measured in a straight line from the plot boundary.</li>
        <li>Anything not listed in this report was not checked. See “Not covered by this report”.</li>
        <li>
          {ap
            ? "Before paying an advance, obtain certified copies of the title deeds, 1-B (ROR) / Adangal and FMB sketch, an encumbrance certificate for the full period, and a written opinion from a property advocate."
            : "Before paying an advance, obtain certified copies of the title deeds, patta and FMB sketch, an encumbrance certificate for the full period, and a written opinion from a property advocate."}
        </li>
      </ul>
      <div className="m" id="rBy">
        {by}
      </div>
    </div>
  );
}
