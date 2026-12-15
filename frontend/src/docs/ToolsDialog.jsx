// Tools: calculators, converters, lookups and the glossary. Opens on the menu, or straight on one tool (prop `tool`).
import { useEffect, useState } from "react";
import { DS } from "../lib/dataSource.js";
import { isAP, isMultiState } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import { Modal } from "./Modal.jsx";
import { AreaConverter, LengthConverter, PriceConverter } from "../tools/ui/Converters.jsx";
import { ApartmentValue, BuildingValue, CapitalGains, StampDuty } from "../tools/ui/Calculators.jsx";
import { FindOwner, FindSro, Glossary } from "../tools/ui/Lookups.jsx";

export const TOOLS = [
  { id: "stamp", group: "Calculators", title: "Stamp duty & registration fee", blurb: "Sale deed charges in Tamil Nadu", Comp: StampDuty },
  { id: "gains", group: "Calculators", title: "Capital gains", blurb: "Tax on selling land or a building", Comp: CapitalGains },
  { id: "flat", group: "Calculators", title: "Flat (apartment) value", blurb: "Composite rate, or UDS + building, with stamp duty", Comp: ApartmentValue },
  { id: "building", group: "Calculators", title: "Building value", blurb: "Plinth area × rate, less depreciation", Comp: BuildingValue },
  { id: "area", group: "Converters", title: "Area units", blurb: "Cent, ground, acre, hectare, sq ft…", Comp: AreaConverter },
  { id: "length", group: "Converters", title: "Length units", blurb: "Feet, metre, chain, link…", Comp: LengthConverter },
  { id: "price", group: "Converters", title: "Land price", blurb: "₹ per sq ft ↔ per cent, ground, acre", Comp: PriceConverter },
  { id: "sro", group: "Lookups", title: "Find your SRO", blurb: "Where a village's documents are registered", Comp: FindSro },
  { id: "owner", group: "Lookups", title: "Find property owner", blurb: "Owner from the Patta (OTP)", Comp: FindOwner },
  { id: "glossary", group: "Reference", title: "Land words glossary", blurb: "Patta, chitta, poramboke… in plain English", Comp: Glossary },
];

const GROUPS = [...new Set(TOOLS.map((t) => t.group))];

export default function ToolsDialog({ tool = null }) {
  const meta = useStore((s) => s.meta);
  const ap = isAP(meta);
  const multi = isMultiState(meta);
  const [open, setOpen] = useState(() => TOOLS.find((t) => t.id === tool)?.id || null);
  useEffect(() => {
    if (meta || typeof DS.meta !== "function") return undefined;
    let on = true;
    Promise.resolve(DS.meta())
      .then((m) => m && on && !useStore.getState().meta && useStore.getState().setMeta(m))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [meta]);
  const current = TOOLS.find((t) => t.id === open);
  const blurb = (t) => {
    if (multi) {
      if (t.id === "stamp") return "Sale deed charges in TN & AP";
      if (t.id === "owner") return "Owner from Patta (TN) or 1-B / Adangal (AP)";
      if (t.id === "glossary") return "Patta, 1-B, Adangal, poramboke… in plain English";
      return t.blurb;
    }
    if (!ap) return t.blurb;
    if (t.id === "stamp") return "Sale deed charges in Andhra Pradesh";
    if (t.id === "owner") return "Owner from Meebhoomi 1-B / Adangal";
    if (t.id === "glossary") return "Patta / 1-B, Adangal, poramboke… in plain English";
    return t.blurb;
  };
  return (
    <Modal title={current ? current.title : "Tools"}>
      {current ? (
        <div className="tl-tool" id={`tool-${current.id}`}>
          <button type="button" className="tl-back" id="toolsBack" onClick={() => setOpen(null)}>
            ← All tools
          </button>
          <current.Comp />
        </div>
      ) : (
        <div className="tl-menu" id="toolsMenu">
          {GROUPS.map((g) => (
            <section key={g}>
              <h4>{g}</h4>
              <div className="tl-grid">
                {TOOLS.filter((t) => t.group === g).map((t) => (
                  <button type="button" key={t.id} data-tool={t.id} onClick={() => setOpen(t.id)}>
                    <b>{t.title}</b>
                    <small>{blurb(t)}</small>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Modal>
  );
}
