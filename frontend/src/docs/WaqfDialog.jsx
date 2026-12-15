// Waqf land check on tnwb.tn.gov.in; the person types the captcha. Props: forReport.
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { fmtWhen } from "../lib/format.js";
import { useStore } from "../store/useStore.js";
import { Modal, useDocStatus, DocStatus } from "./Modal.jsx";
import { ParcelLine, ReportButton, RunBanner, checkFetcher, subFor } from "./shared.jsx";
import { advance, stepLabel } from "./chain.js";
import { useLifetime } from "./useLifetime.js";
import { WaqfResult } from "./resultViews.jsx";
import CaptchaForm from "./parts/CaptchaForm.jsx";
import StatusBox from "./parts/StatusBox.jsx";

const startBody = (p) => {
  const rc = p.rev_codes || {};
  return {
    district: p.district,
    taluk: p.taluk,
    village: p.village,
    district_code: rc.district || "",
    taluk_code: rc.taluk || "",
    village_code: rc.village || "",
    survey_no: p.survey_no,
    sub_division: subFor(p),
  };
};

export default function WaqfDialog({ forReport = false }) {
  const [p] = useState(() => useStore.getState().parcel);
  const [label] = useState(() => stepLabel(useStore.getState().chain));
  const st = useDocStatus();
  // captcha area: "opening" (spinner), then {img, n} (the form), then null
  const [cap, setCap] = useState("opening");
  const [result, setResult] = useState(null);
  const [nextMsg, setNextMsg] = useState(false);
  const sid = useRef(null);
  const capN = useRef(0);
  const started = useRef(false);
  const { mounted, later } = useLifetime();

  const showCap = (img) => setCap({ img, n: ++capN.current });

  const onNew = async () => {
    try {
      const r = await api("/api/docs/waqf/captcha", { session_id: sid.current });
      if (mounted.current) showCap(r.captcha_image_base64);
    } catch (e) {
      if (mounted.current) st.err(e.message);
    }
  };

  const onGo = async (text) => {
    const txt = text.trim();
    if (!txt) return st.err("Type the captcha.");
    st.busy("Searching the Waqf Lands List and reading each institution's lands. This can take a minute.");
    try {
      const r = await api("/api/docs/waqf/search", { session_id: sid.current, captcha_text: txt });
      if (!mounted.current) return;
      if (r.status === "captcha_wrong") {
        st.err(r.message);
        return showCap(r.captcha_image_base64);
      }
      setCap(null);
      useStore.getState().setFact(p, "waqf", { when: new Date().toISOString(), ...r });
      setResult(r);
      st.ok(`Checked on tnwb.tn.gov.in · ${fmtWhen()}`);
      if (forReport && useStore.getState().chain) {
        setNextMsg(true);
        later(advance, 1200);
      }
    } catch (e) {
      if (mounted.current) st.err(e.message);
    }
  };

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in development
    started.current = true;
    if (!p) {
      useStore.getState().closeDialog();
      return;
    }
    (async () => {
      try {
        await checkFetcher();
        const r = await api("/api/docs/waqf/start", startBody(p));
        if (!mounted.current) return;
        sid.current = r.session_id;
        showCap(r.captcha_image_base64);
      } catch (e) {
        if (!mounted.current) return;
        setCap(null);
        st.err(e.message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!p) return null;

  return (
    <Modal title="Waqf land check" busy={st.isBusy}>
      <ParcelLine p={p} />
      {forReport && (
        <RunBanner label={`${label} · Waqf Board lands`} onSkip={advance}>
          Type the captcha. The next step starts on its own.
        </RunBanner>
      )}
      <div className="dhint">
        Searches the Tamil Nadu Waqf Board's Waqf Lands List for this survey number in this village.
      </div>
      <div id="wCap">
        {cap === "opening" && (
          <div className="drow">
            <span className="spin" aria-hidden="true" /> Opening tnwb.tn.gov.in…
          </div>
        )}
        {cap && cap !== "opening" && (
          <CaptchaForm key={cap.n} img={cap.img} submitText="Search Waqf lands" onNew={onNew} onGo={onGo} />
        )}
      </div>
      {nextMsg ? (
        <StatusBox>
          <span className="dok">Waqf check done. Opening the next step…</span>
        </StatusBox>
      ) : (
        <DocStatus status={st} />
      )}
      <div id="xResult">
        {result && (
          <>
            <WaqfResult r={result} />
            <div className="ecbtns">
              <ReportButton />
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
