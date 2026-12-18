// The land report document, rendered inside the preview iframe by LandReport.jsx. Every status shown comes from
// one reportModel() call, so no two sections can disagree.
import { useMemo } from "react";
import { reportModel, reportText } from "./logic.js";
import { ReportBar } from "./page/ReportBar.jsx";
import { Hero } from "./page/Hero.jsx";
import { QuickSummary } from "./page/QuickSummary.jsx";
import { RedFlags } from "./page/RedFlags.jsx";
import { ScoreBars } from "./page/ScoreBars.jsx";
import { LandAnalysis } from "./page/LandAnalysis.jsx";
import { Coverage } from "./page/Coverage.jsx";
import { NextSteps } from "./page/NextSteps.jsx";
import { ScoreRules } from "./page/ScoreRules.jsx";
import { ScoreNotes } from "./page/ScoreNotes.jsx";
import { Disclaimer } from "./page/Disclaimer.jsx";
import { PropertyCard } from "./page/cards/PropertyCard.jsx";
import { EcCard } from "./page/cards/EcCard.jsx";
import { RoadCard } from "./page/cards/RoadCard.jsx";
import { OwnershipCard } from "./page/cards/OwnershipCard.jsx";
import { PattaCard } from "./page/cards/PattaCard.jsx";
import { AregCard } from "./page/cards/AregCard.jsx";
import { WaterCard } from "./page/cards/WaterCard.jsx";
import { GvCard } from "./page/cards/GvCard.jsx";
import { WaqfCard } from "./page/cards/WaqfCard.jsx";
import { HrceCard } from "./page/cards/HrceCard.jsx";
import { PowerCard } from "./page/cards/PowerCard.jsx";
import { BurialCard } from "./page/cards/BurialCard.jsx";
import { FacilitiesCard } from "./page/cards/FacilitiesCard.jsx";
import { NearbyCard } from "./page/cards/NearbyCard.jsx";
import { NuisanceCard } from "./page/cards/NuisanceCard.jsx";
import { TasmacCard } from "./page/cards/TasmacCard.jsx";
import { GwCard } from "./page/cards/GwCard.jsx";
import { SoilCard } from "./page/cards/SoilCard.jsx";
import { ShapeCard } from "./page/cards/ShapeCard.jsx";
import { FmbCard } from "./page/cards/FmbCard.jsx";
import { EcourtsCard } from "./page/cards/EcourtsCard.jsx";
import { LocationCard } from "./page/cards/LocationCard.jsx";
import { Sec } from "./page/SecContext.jsx";

/**
 * props: parcel, facts, now (Date, fixed per open), ai (null while the summary is being drafted,
 *        {j} when it arrived, {error} when it failed), onPrint (print button; hidden in the modal)
 */
export default function ReportPage({ parcel: p, facts, now, ai = null, onPrint }) {
  const { f, checks, C, sc, lists, rules, fresh, rid } = useMemo(() => reportModel(p, facts, now), [p, facts, now]);
  const txt = useMemo(() => reportText(rules, ai, { verdict: sc.verdict, checks }), [rules, ai, sc, checks]);
  const onMap = !!p.geometry;

  return (
    <div id="landReport">
      <ReportBar onPrint={onPrint} />
      <div className="paper">
        <Hero p={p} onMap={onMap} now={now} rid={rid} sc={sc} fresh={fresh} />
        <QuickSummary
          v={sc.verdict}
          flags={lists.issues}
          notChecked={lists.notChecked}
          total={checks.length}
          gaps={lists.notCovered.length}
        />
        <RedFlags flags={lists.issues} />
        <ScoreBars cats={sc.cats} />
        <ScoreNotes sc={sc} />
        <LandAnalysis
          summary={txt.summary}
          counts={{ clear: lists.clear.length, issues: lists.issues.length, notChecked: lists.notChecked.length }}
          toConfirm={txt.toConfirm}
        />
        <Coverage checks={checks} notCovered={lists.notCovered} />
        {/* each <Sec id> must match an entry of SECTIONS (sections.js), for "Download separately" */}
        <Sec id="property"><PropertyCard p={p} f={f} onMap={onMap} c={C.boundary} /></Sec>
        <Sec id="owner"><OwnershipCard f={f} c={C.owner_match} /></Sec>
        <Sec id="patta"><PattaCard p={p} f={f} c={C.patta} /></Sec>
        <Sec id="areg"><AregCard f={f} C={C} /></Sec>
        <Sec id="fmb"><FmbCard f={f} c={C.fmb} /></Sec>
        <Sec id="ec"><EcCard p={p} f={f} c={C.encumbrance} /></Sec>
        <Sec id="waqf"><WaqfCard f={f} c={C.waqf} /></Sec>
        <Sec id="hrce"><HrceCard f={f} c={C.hrce} /></Sec>
        <Sec id="ecourts"><EcourtsCard f={f} c={C.ecourts} /></Sec>
        <Sec id="shape"><ShapeCard p={p} /></Sec>
        <Sec id="road"><RoadCard p={p} c={C.road} /></Sec>
        <Sec id="water"><WaterCard p={p} c={C.water} /></Sec>
        <Sec id="burial"><BurialCard p={p} c={C.burial} /></Sec>
        <Sec id="power"><PowerCard p={p} c={C.ht_line} /></Sec>
        <Sec id="location"><LocationCard p={p} C={C} /></Sec>
        <Sec id="nuisance"><NuisanceCard p={p} c={C.nuisance} /></Sec>
        <Sec id="tasmac"><TasmacCard p={p} c={C.tasmac} /></Sec>
        <Sec id="groundwater"><GwCard p={p} c={C.groundwater} /></Sec>
        <Sec id="soil"><SoilCard p={p} c={C.soil} /></Sec>
        <Sec id="nearby"><NearbyCard p={p} c={C.nearby} /></Sec>
        <Sec id="facilities"><FacilitiesCard p={p} f={f} c={C.facilities} /></Sec>
        <Sec id="guideline"><GvCard p={p} f={f} c={C.guideline} /></Sec>
        <NextSteps steps={txt.nextSteps} />
        <ScoreRules />
        <Disclaimer by={txt.by} state={p.state} />
      </div>
    </div>
  );
}
