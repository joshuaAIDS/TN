// Temple land check: TN HR&CE (hrce.tn.gov.in, mobile + captcha + OTP) or AP IGRS Section 22-A (instant JSON).
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { fmtWhen } from "../lib/format.js";
import { plotIsAP } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import { Modal, useDocStatus, DocStatus } from "./Modal.jsx";
import { ParcelLine, ReportButton, RunBanner, checkFetcher, subFor } from "./shared.jsx";
import { advance, stepLabel } from "./chain.js";
import { useLifetime } from "./useLifetime.js";
import { HrceResult } from "./resultViews.jsx";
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

export default function HrceDialog({ forReport = false }) {
  const [p] = useState(() => useStore.getState().parcel);
  const meta = useStore((s) => s.meta);
  const ap = plotIsAP(p, meta);
  const [label] = useState(() => stepLabel(useStore.getState().chain));
  const st = useDocStatus();
  // phase: "opening" | {img, n} (mobile + captcha step) | "otp" | null
  const [cap, setCap] = useState("opening");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [result, setResult] = useState(null);
  const [nextMsg, setNextMsg] = useState(false);
  const sid = useRef(null);
  const capN = useRef(0);
  const started = useRef(false);
  const { mounted, later } = useLifetime();

  const showCap = (img) => setCap({ img, n: ++capN.current });

  const finishResult = (r, host = "hrce.tn.gov.in") => {
    setCap(null);
    useStore.getState().setFact(p, "hrce", { when: new Date().toISOString(), ...r });
    setResult(r);
    st.ok(`Checked on ${host} · ${fmtWhen()}`);
    if (forReport && useStore.getState().chain) {
      setNextMsg(true);
      later(advance, 1200);
    }
  };

  const onNew = async () => {
    try {
      const r = await api("/api/docs/hrce/captcha", { session_id: sid.current });
      if (mounted.current) showCap(r.captcha_image_base64);
    } catch (e) {
      if (mounted.current) st.err(e.message);
    }
  };

  const onSendOtp = async (captchaText) => {
    const num = mobile.replace(/\D/g, "");
    const txt = captchaText.trim();
    if (num.length !== 10) return st.err("Enter a valid 10-digit mobile number.");
    if (!txt) return st.err("Type the captcha.");
    st.busy("Sending OTP request to hrce.tn.gov.in…");
    try {
      const r = await api("/api/docs/hrce/send-otp", {
        session_id: sid.current,
        mobile_no: num,
        captcha_text: txt,
      });
      if (!mounted.current) return;
      if (r.status === "captcha_wrong") {
        st.err(r.message);
        return showCap(r.captcha_image_base64);
      }
      if (r.status === "otp_sent") {
        setCap("otp");
        setOtp("");
        return st.ok(r.message || "OTP sent to your mobile number.");
      }
      finishResult(r);
    } catch (e) {
      if (mounted.current) st.err(e.message);
    }
  };

  const onSubmitOtp = async () => {
    const code = otp.trim();
    if (!code) return st.err("Enter the OTP.");
    st.busy("Verifying OTP and reading HR&CE temple lands for this location. This can take a minute.");
    try {
      const r = await api("/api/docs/hrce/submit-otp", {
        session_id: sid.current,
        otp_text: code,
      });
      if (!mounted.current) return;
      if (r.status === "otp_wrong") return st.err(r.message);
      if (r.status === "captcha_wrong") {
        st.err(r.message);
        return showCap(r.captcha_image_base64);
      }
      finishResult(r);
    } catch (e) {
      if (mounted.current) st.err(e.message);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!p) {
      useStore.getState().closeDialog();
      return;
    }
    (async () => {
      try {
        await checkFetcher();
        if (ap) {
          st.busy("Checking temple & Section 22-A records on registration.ap.gov.in…");
          const r = await api("/api/docs/ap/temple", {
            district: p.district,
            taluk: p.taluk,
            village: p.village,
            survey_no: p.survey_no,
            sub_division: subFor(p),
          });
          if (!mounted.current) return;
          return finishResult(r, "registration.ap.gov.in");
        }
        const r = await api("/api/docs/hrce/start", startBody(p));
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
    <Modal title={ap ? "Temple land check (AP)" : "HR&CE temple land check"} busy={st.isBusy}>
      <ParcelLine p={p} />
      {!ap && forReport && (
        <RunBanner label={`${label} · HR&CE temple lands`} onSkip={advance}>
          Enter your mobile number, captcha and OTP. The next step starts on its own.
        </RunBanner>
      )}
      <div className="dhint">
        {ap
          ? "Checks IGRS AP temple & Section 22-A prohibited property records (registration.ap.gov.in) for this survey number."
          : "Searches the Tamil Nadu HR&CE Department temple lands register (hrce.tn.gov.in) for this survey number in this village."}
      </div>
      <div id="hCap">
        {cap === "opening" && (
          <div className="drow">
            <span className="spin" aria-hidden="true" />{" "}
            {ap ? "Checking registration.ap.gov.in…" : "Opening hrce.tn.gov.in…"}
          </div>
        )}
        {!ap && cap && typeof cap === "object" && (
          <>
            <div className="dgrid3" style={{ marginBottom: 8 }}>
              <label>
                Mobile number for OTP
                <input
                  id="hMob"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10 digits"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                />
              </label>
              <span className="dhint" style={{ gridColumn: "span 2" }}>
                hrce.tn.gov.in sends an OTP before opening temple land search.
              </span>
            </div>
            <CaptchaForm key={cap.n} img={cap.img} submitText="Send OTP" onNew={onNew} onGo={onSendOtp} />
          </>
        )}
        {!ap && cap === "otp" && (
          <div className="drow" style={{ marginTop: 8 }}>
            <label>
              OTP
              <input
                id="hOtp"
                autoFocus
                inputMode="numeric"
                maxLength={6}
                placeholder="6 digits"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && onSubmitOtp()}
              />
            </label>
            <button type="button" className="dbtn" id="hOtpGo" onClick={onSubmitOtp}>
              Verify OTP & search temple lands
            </button>
          </div>
        )}
      </div>
      {nextMsg ? (
        <StatusBox>
          <span className="dok">Temple land check done. Opening the next step…</span>
        </StatusBox>
      ) : (
        <DocStatus status={st} />
      )}
      <div id="hResult">
        {result && (
          <>
            <HrceResult r={result} />
            <div className="ecbtns">
              <ReportButton />
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
