import { fmtIN as fmt } from "../../lib/format.js";
import { gvParse, gvFacts } from "../logic.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { s } from "./ui/s.js";

export function GvBody({ p, f }) {
  const g = gvFacts(f);
  if (!g)
    return (
      <NotChecked
        what={
          p?.state === "AP"
            ? "the market value was not read from registration.ap.gov.in"
            : "the guideline value was not read from tnreginet.gov.in or the TNGIS GI Viewer"
        }
      />
    );
  const v = gvParse(g.text) || gvParse(g.alt);
  const sd = g.sd ?? 7,
    rf = g.rf ?? 2;
  const est = v && p.area_sqm ? v.rate * v.perSqm * p.area_sqm : null;
  return (
    <>
      <Kv
        rows={[
          ["Guideline value", s(g.text) + (g.alt && g.alt !== g.text ? ` · ${s(g.alt)}` : "")],
          [
            "Survey row",
            g.survey ? (
              <>
                {s(g.survey)}
                {g.exact === false ? (
                  <>
                    {" "}
                    <small>(closest row)</small>
                  </>
                ) : null}
              </>
            ) : (
              ""
            ),
          ],
          ["Land classification", s(g.cls || "")],
          ["Effective from", s(g.eff || "")],
          [
            "Estimated value of the plot",
            est ? (
              <>
                ₹{fmt(est)} <small>(rate × {fmt(p.area_sqm)} m² map area)</small>
              </>
            ) : (
              ""
            ),
          ],
          [`Stamp duty (${sd}%)`, est ? `₹${fmt((est * sd) / 100)}` : ""],
          [`Registration fee (${rf}%)`, est ? `₹${fmt((est * rf) / 100)}` : ""],
        ]}
      />
      <Src>
        {`Source: ${s(g.source)}. Duty and fee are charged on the higher of the sale price and the ${p?.state === "AP" ? "market value" : "guideline value"}; the estimate uses the map area, not the recorded extent. Confirm the current fee on ${p?.state === "AP" ? "registration.ap.gov.in" : "tnreginet.gov.in"} before registration.`}
      </Src>
    </>
  );
}
