import { TONE } from "../../lib/status.js";
import Title from "../parts/Title.jsx";
import Note from "../parts/Note.jsx";
import { DIR_NAME, FACING, shapeSummary, sidesText } from "../../report/logic/vastu.js";

export function shapeCheck(s) {
  if (!s || s.status !== "ok") return null;
  const front = s.likely_front;
  return {
    tone: TONE.none,
    cls: "rw small",
    body: (
      <>
        <Title>Plot shape: {shapeSummary(s)}</Title>
        <div>{sidesText(s)}.</div>
        {front ? (
          <div>
            Likely road side: {DIR_NAME[front]} (no survey adjoins it). {FACING[front].text}
          </div>
        ) : (
          <div>Every side touches another survey, so the road side is not known: pick it in the land report.</div>
        )}
        <Note>From the map outline. Vastu is a tradition, not a legal or engineering check.</Note>
      </>
    ),
  };
}
