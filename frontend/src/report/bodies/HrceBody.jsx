import { dateTime } from "../logic/dates.js";
import { nOf } from "../logic/plural.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { s } from "./ui/s.js";

export function HrceBody({ f }) {
  const H = f.hrce;
  if (!H) return <NotChecked what="the temple land register was not searched for this survey" />;
  const ap = H.state === "AP";
  const list = (H.matches || []).length ? H.matches : H.check || [];
  return (
    <>
      {H.status === "hrce" ? (
        <div className="alert bad">
          <b>{ap ? "This survey is listed as temple land (Section 22-A)." : "This survey is listed as HR&CE temple land."}</b> Temple property cannot be sold privately.
        </div>
      ) : null}
      <Kv
        rows={[
          [
            "Result",
            {
              hrce: ap ? "Listed as temple land (Section 22-A)" : "Listed as HR&CE temple land",
              check: ap ? "Section 22-A prohibited entry (or different sub-division)" : "Possible entry: check it",
              clear: ap ? "Not in the Temple / Section 22-A list" : "Not in the HR&CE temple lands register",
            }[H.status] || "–",
          ],
          [
            "Searched",
            `${s(H.searched?.village || "")} · survey ${s(H.searched?.survey_no || "")}${H.searched?.sub_division ? "/" + s(H.searched.sub_division) : ""}`,
          ],
          [
            "Coverage",
            ap
              ? `${H.institutions_found} temple ${H.institutions_found === 1 ? "entry" : "entries"} and ${nOf(H.land_rows_read, "Section 22-A entry", "Section 22-A entries")} read`
              : `${H.institutions_checked} of ${nOf(H.institutions_found, "temple institution")} in the ${s(H.scope)}, ${nOf(H.land_rows_read, "land entry", "land entries")} read${H.capped ? " (list was long; not all checked)" : ""}`,
          ],
          ...list.map((m) => [
            s(m.temple_name_en || m.temple_name || "Temple land"),
            `ID ${s(m.temple_id)} · ${s(m.village || m.town)} · survey ${s(m.survey)}${m.subdiv ? "/" + s(m.subdiv) : ""}${m.extent ? " · " + s(m.extent) : ""}${m.why ? " · " + s(m.why) : ""}`,
          ]),
        ]}
      />
      <Src>
        {`Source: ${s(H.source)} · checked ${dateTime(H.when)}.`}
      </Src>
    </>
  );
}
