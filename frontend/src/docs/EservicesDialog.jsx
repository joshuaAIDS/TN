// Patta / Chitta, FMB sketch and A-Register (eservices.tn.gov.in, OTP). The form is filled on eservices as soon as
// the dialog opens; the person types the mobile number, then the OTP, and the record is saved to the plot's facts.
import { useState } from "react";
import { useStore } from "../store/useStore.js";
import { Modal, DocStatus } from "./Modal.jsx";
import { ParcelLine } from "./shared.jsx";
import { useEservicesFlow } from "./eservices/useEservicesFlow.js";
import EservicesLocation from "./eservices/EservicesLocation.jsx";
import EservicesRunBanner from "./eservices/EservicesRunBanner.jsx";
import SearchByRadios from "./eservices/SearchByRadios.jsx";
import SurveyBox from "./eservices/SurveyBox.jsx";
import PattaBox from "./eservices/PattaBox.jsx";
import MobileRow from "./eservices/MobileRow.jsx";
import OtpBox from "./eservices/OtpBox.jsx";
import RichStatus from "./eservices/RichStatus.jsx";
import EservicesResult from "./eservices/EservicesResult.jsx";

export default function EservicesDialog({ kind = "patta", forReport = false }) {
  const [p] = useState(() => useStore.getState().parcel);
  const chain = useStore((s) => s.chain);
  const f = useEservicesFlow({ p, kind, forReport });
  const { isFmb, isAreg, surveyOnly, st, vals } = f;

  if (!p) return null;
  const title = isFmb ? "FMB sketch" : isAreg ? "A-Register: land type" : "Patta / Chitta";
  const bySurvey = vals.by === "survey" || surveyOnly;
  return (
    <Modal title={title} busy={st.isBusy}>
      <ParcelLine p={p} />
      <EservicesLocation p={p} />
      {forReport && <EservicesRunBanner chain={chain} isAreg={isAreg} />}
      {isAreg && (
        <div className="dhint">
          The A-Register shows whether this survey is private (ryotwari) land or government, temple, water-body or
          poramboke land.
        </div>
      )}
      {!surveyOnly && <SearchByRadios by={vals.by} setV={f.setV} startFill={f.startFill} />}
      <SurveyBox show={bySurvey} surveyOnly={surveyOnly} changeProps={f.changeProps} />
      <PattaBox show={!bySurvey} changeProps={f.changeProps} />
      <MobileRow value={vals.mobile} onChange={(v) => f.setV("mobile", v)} onEnter={() => !st.isBusy && f.onGo()} />
      <button type="button" className="dbtn" id="xGo" onClick={f.onGo}>
        {f.goLabel}
      </button>
      <OtpBox
        shown={f.otpShown}
        value={vals.otp}
        onChange={(v) => f.setV("otp", v)}
        inputRef={f.otpInput}
        onSubmit={f.onOtpGo}
      />
      {f.rich ? <RichStatus rich={f.rich} onPickSub={f.onPickSub} /> : <DocStatus status={st} />}
      <EservicesResult result={f.result} isFmb={isFmb} isAreg={isAreg} p={p} />
    </Modal>
  );
}
