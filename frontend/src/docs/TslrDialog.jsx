// TSLR extract (town survey land register, OTP). The map has no ward or block for town plots, so the fetcher fills
// what it can and returns the portal's own list whenever it needs a choice (town, ward, block, survey, sub-division).
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { fmtWhen } from "../lib/format.js";
import { useStore } from "../store/useStore.js";
import { Modal, DocStatus } from "./Modal.jsx";
import { ParcelLine, RunBanner, checkFetcher, subFor, rememberSub } from "./shared.jsx";
import { advance, stepLabel } from "./chain.js";
import { useLifetime } from "./useLifetime.js";
import { AregResult } from "./PattaResult.jsx";
import { tslrBody, tslrFacts, isMobile, isOtp, maskMobile } from "./eservices.logic.js";
import { readMobile, saveMobile } from "./eservices/savedMobile.js";
import { useEserviceStatus } from "./eservices/useEserviceStatus.js";
import OtpBox from "./eservices/OtpBox.jsx";
import OtpNotice from "./eservices/OtpNotice.jsx";
import StatusBox from "./parts/StatusBox.jsx";

export default function TslrDialog({ forReport = false }) {
  const [p] = useState(() => useStore.getState().parcel);
  const chain = useStore((s) => s.chain);
  const { st, rich, S: status, alive } = useEserviceStatus();
  const { later } = useLifetime();
  const [vals, setVals] = useState(() => ({
    town: p?.village ?? "",
    ward: "",
    block: "",
    survey: p?.survey_no == null ? "" : String(p.survey_no),
    sub: subFor(p),
    mobile: readMobile(),
    otp: "",
  }));
  const vref = useRef(vals);
  const setV = (k, v) => {
    vref.current = { ...vref.current, [k]: v };
    setVals(vref.current);
  };
  const [choose, setChoose] = useState(null); // {r, value}: the portal asks for a choice
  const [hint, setHint] = useState(null); // "Filled: ..." entries
  const [mobBox, setMobBox] = useState(false);
  const [fillOff, setFillOff] = useState(false);
  const [otpShown, setOtpShown] = useState(false);
  const [otpLabel, setOtpLabel] = useState("Get OTP");
  const [result, setResult] = useState(null);

  const started = useRef(false);
  const sid = useRef(null);
  const otpInput = useRef(null);
  const [otpFocus, setOtpFocus] = useState(0);

  const S = {
    ...status,
    /** clears the status and enables "Fill the TSLR form" again */
    unbusy: () => {
      status.clear();
      if (alive.current) setFillOff(false);
    },
  };

  useEffect(() => {
    if (otpFocus) otpInput.current?.focus();
  }, [otpFocus]);

  const handle = (r) => {
    S.unbusy();
    if (!alive.current) return;
    if (r.session_id) sid.current = r.session_id;
    if (r.status === "choose" || r.status === "need") {
      setChoose({ r, value: r.status === "choose" ? (r.options?.[0]?.value ?? "") : "" });
      return;
    }
    const entries = Object.entries(r.picked || {});
    setChoose(null);
    setHint(entries.length ? entries : null);
    if (r.status === "filled") {
      setMobBox(true);
      setFillOff(true);
      S.ok("TSLR form filled. Press Get OTP.");
      if (forReport && isMobile(vref.current.mobile)) onOtp(); // land report: send the OTP straight away
    }
    if (r.status === "otp_sent") {
      setOtpShown(true);
      setOtpFocus((n) => n + 1);
      setOtpLabel("Resend OTP");
      S.rich(<OtpNotice who={maskMobile(vref.current.mobile.trim())} r={r} />);
    }
  };

  const onPick = async () => {
    const { r, value } = choose;
    S.busy(`Choosing the ${r.label}…`);
    try {
      handle(await api("/api/docs/tslr/choose", { session_id: sid.current, field: r.field, value }));
    } catch (e) {
      S.unbusy();
      S.err(e.message);
    }
  };

  const onFill = async () => {
    S.busy("Opening eservices.tn.gov.in and filling in the district, taluk and town…");
    try {
      await checkFetcher();
      handle(await api("/api/docs/tslr/start-search", tslrBody(p, vref.current)));
    } catch (e) {
      S.unbusy();
      S.err(e.message);
    }
  };

  const onOtp = async () => {
    const mob = vref.current.mobile.trim();
    if (!isMobile(mob)) return S.err("Enter a 10-digit mobile number.");
    saveMobile(mob);
    S.busy("Requesting OTP…");
    try {
      const res = await api("/api/docs/tslr/send-otp", { session_id: sid.current, mobile_no: mob });
      handle({ ...res, status: "otp_sent" });
    } catch (e) {
      S.unbusy();
      S.err(e.message);
    }
  };

  const onOtpGo = async () => {
    const otp = vref.current.otp.trim();
    if (!isOtp(otp)) return S.err("Enter the OTP.");
    S.busy("Submitting OTP and reading the TSLR extract…");
    try {
      const r = await api("/api/docs/tslr/submit-otp", { session_id: sid.current, otp_text: otp });
      S.unbusy();
      if (alive.current) setOtpShown(false);
      if (r.status !== "success") return S.err(r.message || "No record found. Start again.");
      S.ok(`TSLR extract fetched from eservices.tn.gov.in · ${fmtWhen()}`);
      const store = useStore.getState();
      rememberSub(p, (r.picked || {}).subdiv_no || vref.current.sub);
      store.setFact(p, tslrFacts(r, store.getFacts(p), new Date().toISOString()));
      if (alive.current) setResult({ r, sid: sid.current });
      if (forReport && useStore.getState().chain) {
        S.rich(<span className="dok">TSLR read. Opening the next step…</span>);
        later(advance, 1200);
      }
    } catch (e) {
      S.unbusy();
      S.err(e.message);
    }
  };

  useEffect(() => {
    if (started.current || !p) return;
    started.current = true; // start straight away (once, even under StrictMode); only choices and the OTP need the person
    onFill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!p) return null;
  const inp = (name, props = {}) => ({
    value: vals[name],
    onChange: (e) => setV(name, e.target.value),
    ...props,
  });
  return (
    <Modal title="TSLR extract (town land)" busy={st.isBusy}>
      <ParcelLine p={p} />
      {forReport && (
        <RunBanner label={`${stepLabel(chain)} · TSLR (town land record)`} onSkip={advance}>
          Choose the ward and block if asked, then type the OTP. The next step starts on its own.
        </RunBanner>
      )}
      <div className="dhint">
        For land inside a town or city, such as Chennai and municipalities. Leave the ward and block empty if you do not
        know them; the portal's list is shown to choose from.
      </div>
      <div className="dgrid3">
        <label>
          Town
          <input id="tTown" {...inp("town")} />
        </label>
        <label>
          Ward
          <input id="tWard" placeholder="Choose from the list" {...inp("ward")} />
        </label>
        <label>
          Block
          <input id="tBlock" placeholder="Choose from the list" {...inp("block")} />
        </label>
      </div>
      <div className="dgrid3">
        <label>
          Town survey number
          <input id="tS" {...inp("survey")} />
        </label>
        <label>
          Sub-division
          <input id="tSub" placeholder="- if none" {...inp("sub")} />
        </label>
        <span></span>
      </div>
      <button type="button" className="dbtn" id="tFill" disabled={fillOff} onClick={onFill}>
        Fill the TSLR form
      </button>
      <div id="tChoose">
        {choose ? (
          <div className="rprun">
            <b>Choose the {choose.r.label}</b> {choose.r.given ? `“${choose.r.given}” is not in the portal's list. ` : ""}
            Choose it from the eservices list:
            <div className="drow">
              {choose.r.status === "choose" ? (
                <select
                  id="tPick"
                  value={choose.value}
                  onChange={(e) => setChoose({ ...choose, value: e.target.value })}
                >
                  {choose.r.options.map((o, i) => (
                    <option key={o.value + ":" + i} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="tPick"
                  placeholder={choose.r.label}
                  value={choose.value}
                  onChange={(e) => setChoose({ ...choose, value: e.target.value })}
                />
              )}
              <button type="button" className="dbtn" id="tPickGo" onClick={onPick}>
                Continue
              </button>
            </div>
          </div>
        ) : hint ? (
          <div className="dhint">
            Filled:{" "}
            {hint.map(([k, v], i) => (
              <span key={k}>
                {i > 0 && " · "}
                {k.replace(/_no$/, "")}: <b>{String(v ?? "")}</b>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <div className="dgrid3" id="tMobBox" style={mobBox ? undefined : { display: "none" }}>
        <label>
          Mobile number for the OTP
          <input
            id="xM"
            inputMode="numeric"
            maxLength={10}
            placeholder="10 digits"
            value={vals.mobile}
            onChange={(e) => setV("mobile", e.target.value)}
          />
        </label>
        <button type="button" className="dbtn" id="tOtp" onClick={onOtp}>
          {otpLabel}
        </button>
        <span></span>
      </div>
      <OtpBox
        shown={otpShown}
        value={vals.otp}
        onChange={(v) => setV("otp", v)}
        inputRef={otpInput}
        onSubmit={onOtpGo}
      />
      {rich ? (
        <StatusBox>{rich}</StatusBox>
      ) : (
        <DocStatus status={st} />
      )}
      <div id="xResult">{result && <AregResult r={result.r} sid={result.sid} tslr />}</div>
    </Modal>
  );
}
