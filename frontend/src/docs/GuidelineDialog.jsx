// Guideline value from TNREGINET (no captcha), used when the TNGIS GI Viewer gives none. Props: forReport.
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { fmtWhen } from "../lib/format.js";
import { useStore } from "../store/useStore.js";
import { Modal, useDocStatus, DocStatus } from "./Modal.jsx";
import { ParcelLine, ReportButton, RunBanner, checkFetcher, subFor } from "./shared.jsx";
import { advance, stepLabel } from "./chain.js";
import { useLifetime } from "./useLifetime.js";
import { GuidelineResult } from "./resultViews.jsx";

const guidelineBody = (p, E = {}) => ({
  survey_no: p.survey_no,
  sub_division: subFor(p),
  district: p.district,
  village: p.village,
  reg_district: E.reg_district || "",
  sro: E.sro || "",
  reg_village: E.reg_village || "",
});

export default function GuidelineDialog({ forReport = false }) {
  const [p] = useState(() => useStore.getState().parcel);
  const [label] = useState(() => stepLabel(useStore.getState().chain));
  const st = useDocStatus();
  const [result, setResult] = useState(null);
  const { mounted, later } = useLifetime();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in development
    started.current = true;
    if (!p) {
      useStore.getState().closeDialog();
      return;
    }
    (async () => {
      st.busy("Reading the guideline value from TNREGINET (Registration Department). This takes about 30 seconds.");
      try {
        await checkFetcher();
        const r = await api("/api/docs/guideline/lookup", guidelineBody(p, useStore.getState().getFacts(p).ec));
        useStore.getState().setFact(p, "guideline", { when: new Date().toISOString(), ...r });
        if (!mounted.current) return;
        setResult(r);
        if (r.status === "success") st.ok(`Guideline value from tnreginet.gov.in · ${fmtWhen()}`);
        else st.err(r.message || "No guideline value is listed for this survey.");
      } catch (e) {
        if (mounted.current) st.err(e.message);
      }
      if (mounted.current && forReport && useStore.getState().chain) later(advance, 1500);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!p) return null;

  return (
    <Modal title="Guideline value" busy={st.isBusy}>
      <ParcelLine p={p} />
      {forReport && (
        <RunBanner label={`${label} · Guideline value`} onSkip={advance}>
          From TNREGINET, no captcha.
        </RunBanner>
      )}
      <DocStatus status={st} />
      <div id="xResult">
        {result && (
          <>
            <GuidelineResult r={result} />
            <div className="ecbtns">
              <ReportButton />
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
