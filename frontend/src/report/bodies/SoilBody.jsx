import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { Src } from "./ui/Src.jsx";
import { s } from "./ui/s.js";
import { soilAway, soilName } from "../logic/soilText.js";

const RISK = { high: "High: get a soil test and a foundation designed for it", medium: "Check before building", low: "Usual" };

export function SoilBody({ p }) {
  const S = p.soil;
  if (!S || S.status === "not_loaded") return <NotChecked what="the SoilGrids soil data is not available" />;
  if (S.status !== "ok") return <Src>{s(S.note || "No soil estimate here")}</Src>;
  return (
    <>
      <Kv
        rows={[
          ["Soil", soilName(S)],
          [`Texture at ${S.depth}`, `${S.texture} · clay ${S.clay_pct}%, sand ${S.sand_pct}%, silt ${S.silt_pct}%`],
          ["For building", RISK[S.risk] || S.risk],
          ["What it means", s(S.note)],
        ]}
      />
      <Src>{`Source: ${s(S.source)}. A 250 m estimate${soilAway(S)}, not a soil test.`}</Src>
    </>
  );
}
