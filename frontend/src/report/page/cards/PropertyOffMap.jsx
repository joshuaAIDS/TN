import { Card } from "../../bodies/ui/Card.jsx";
import { Kv } from "../../bodies/ui/Kv.jsx";
import { NotChecked } from "../../bodies/ui/NotChecked.jsx";
import { StatusTag } from "../StatusTag.jsx";
import { surveyLabel } from "../../logic/plot.js";

// Property identification for a plot that is only known from an uploaded document.
export function PropertyOffMap({ p, c }) {
  return (
    <Card ic="plot" title="Property identification" sub="From the uploaded document" badge={<StatusTag c={c} />}>
      <Kv
        rows={[
          ["Survey number", surveyLabel(p)],
          ["All surveys in the document", p.all_surveys && p.all_surveys.includes(",") ? p.all_surveys : ""],
          [
            "Village",
            <>
              {p.village || "–"}
              {p.village_en ? <small> ({p.village_en})</small> : ""}
            </>,
          ],
          [p.state === "AP" ? "Mandal" : "Taluk", p.taluk || "–"],
          ["District", p.district || "–"],
          ["Registration office", p.sro ? p.sro + " SRO" : ""],
        ]}
      />
      <NotChecked what="boundary, area and neighbouring surveys, because this district is not on the PlotChoice map" />
    </Card>
  );
}
