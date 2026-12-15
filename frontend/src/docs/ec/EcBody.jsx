// The EC dialog for a known plot `p`.
import { useStore } from "../../store/useStore.js";
import { Modal, DocStatus } from "../Modal.jsx";
import { ParcelLine } from "../shared.jsx";
import { useEcFlow } from "./useEcFlow.js";
import EcLocationRow from "./EcLocationRow.jsx";
import EcRunBanner from "./EcRunBanner.jsx";
import EcHint from "./EcHint.jsx";
import EcAlts from "./EcAlts.jsx";
import EcPeriodRow from "./EcPeriodRow.jsx";
import CaptchaBox from "./CaptchaBox.jsx";
import EcResult from "./EcResult.jsx";

export default function EcBody({ p, forReport, parcel: parcelProp, facts, onFacts }) {
  const chain = useStore((s) => s.chain);
  const { st, loc, search, skip, goUpload } = useEcFlow({ p, forReport, parcel: parcelProp, facts, onFacts });
  return (
    <Modal title="Encumbrance Certificate (EC)" busy={st.isBusy}>
      <ParcelLine p={p} />
      <EcLocationRow
        H={loc.H}
        dists={loc.dists}
        sros={loc.sros}
        villages={loc.villages}
        sel={loc.sel}
        auto={loc.auto}
        onZone={loc.onZone}
        onDistrict={loc.onDistrict}
        onSro={loc.onSro}
        onVillage={loc.onVillage}
      />
      {forReport && <EcRunBanner chain={chain} parcelProp={parcelProp} onSkip={skip} />}
      <EcHint hint={loc.hint} />
      <EcAlts alts={loc.alts} onPick={(m) => loc.selectCodes(m, loc.H)} />
      <EcPeriodRow
        from={search.from}
        setFrom={search.setFrom}
        to={search.to}
        setTo={search.setTo}
        sv={search.sv}
        setSv={search.setSv}
        sd={search.sd}
        setSd={search.setSd}
        sdRef={search.sdRef}
      />
      <button
        type="button"
        className="dbtn"
        id="eGo"
        disabled={search.goDisabled}
        onClick={() => search.startSearch(loc.chosen)}
      >
        {search.goLabel}
      </button>
      <CaptchaBox cap={search.cap} setCap={search.setCap} inputRef={search.capRef} onSubmit={search.submitCaptcha} />
      <DocStatus status={st} />
      <EcResult result={search.result} setFrom={search.setFrom} st={st} goUpload={goUpload} />
    </Modal>
  );
}
