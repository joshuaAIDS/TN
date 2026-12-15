import { useState } from "react";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { DIR_NAME, FACING, VASTU_NOTE, defaultFront, shapeNotes, shapeSummary, sidesText } from "../logic/vastu.js";

export function ShapeBody({ p }) {
  const S = p.shape;
  const [front, setFront] = useState(() => (S?.status === "ok" ? defaultFront(S) : "N"));
  if (!S || S.status !== "ok") return <NotChecked what="the plot outline could not be measured" />;
  const side = S.sides.find((x) => x.faces === front) || S.sides[0];
  return (
    <>
      <Kv
        rows={[
          ["Shape", shapeSummary(S)],
          ["Sides", `${sidesText(S)}.`],
          [
            "Side lengths",
            S.sides.map((x) => `${x.faces} ${Math.round(x.length_m)} m${x.open_m >= 3 ? " (no survey adjoins)" : ""}`).join(" · "),
          ],
        ]}
      />
      <div className="shape-front">
        <label htmlFor="shapeFront">Road / entrance side</label>{" "}
        <select id="shapeFront" value={side.faces} onChange={(e) => setFront(e.target.value)}>
          {S.sides.map((x) => (
            <option key={x.faces} value={x.faces}>
              {DIR_NAME[x.faces]}
              {x.faces === S.likely_front ? " (likely: no survey adjoins it)" : ""}
            </option>
          ))}
        </select>
      </div>
      <ul className="shape-notes">
        <li data-tone={FACING[side.faces].tone}>{FACING[side.faces].text}</li>
        {shapeNotes(S).map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <Src>{`${VASTU_NOTE} Confirm the road side and the measurements on site and against the FMB sketch.`}</Src>
    </>
  );
}
