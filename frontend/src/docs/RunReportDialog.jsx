// "Land report: what to fetch". The ticked online checks run one dialog after another (docs/chain.js), then the
// report opens. The choice is remembered in this browser (RUN_KEY).
import { useEffect, useState } from "react";
import { fmtDay, fmtWhen } from "../lib/format.js";
import { plotIsAP } from "../lib/stateConfig.js";
import { useStore, useFacts } from "../store/useStore.js";
import { openReport } from "../report/openReport.js";
import { Modal, DocStatus, useDocStatus } from "./Modal.jsx";
import { ParcelLine } from "./shared.jsx";
import { STEP_INFO, RUN_KEY, isUrban, ecDone, startChain } from "./chain.js";

const readSaved = () => {
  try {
    return JSON.parse(localStorage.getItem(RUN_KEY) || "{}");
  } catch {
    return {}; // storage is off
  }
};

export default function RunReportDialog() {
  const p = useStore((s) => s.parcel);
  const meta = useStore((s) => s.meta);
  const ap = plotIsAP(p, meta);
  const F = useFacts(p);
  const st = useDocStatus();
  const [saved] = useState(readSaved);
  const [picks, setPicks] = useState({}); // what the person ticked / unticked in this dialog

  useEffect(() => {
    if (!p) {
      alert("Click a plot on the map first.");
      useStore.getState().closeDialog();
    }
  }, [p]);
  if (!p) return null;

  if (ap) {
    return (
      <Modal title="Land report: Andhra Pradesh" busy={st.isBusy}>
        <ParcelLine p={p} />
        <div className="dhint">
          Always included, from the map: the survey details and the map checks (road widening, water bodies,
          groundwater, soil type, power lines, burial grounds, nearby places, railways, aerodromes, quarries, defence
          land), plus any eCourts search or uploaded EC / 1-B / Adangal records.
        </div>
        <div className="ecbtns" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="dbtn"
            id="runNow"
            onClick={() => {
              useStore.getState().closeDialog({ byUser: true });
              openReport({ force: true });
            }}
          >
            Prepare land report
          </button>
          <button
            type="button"
            className="dbtn link"
            onClick={() => useStore.getState().openDialog("apPortal", { tab: "ec" })}
          >
            Open IGRS AP / Meebhoomi portals
          </button>
        </div>
      </Modal>
    );
  }

  const urban = isUrban(p);
  const done = {
    ec: ecDone(F, p),
    waqf: !!F.waqf,
    hrce: !!F.hrce,
    patta: !!F.patta,
    areg: !!F.areg,
    tslr: !!(F.tslr || (urban && F.patta)),
    tngis: !!F.tngis,
    gv: !!(F.guideline?.status === "success" || F.tngis?.guideline),
  };
  const offered = urban
    ? ["ec", "tngis", "gv", "tslr", "waqf", "hrce"]
    : ["ec", "tngis", "gv", "patta", "areg", "waqf", "hrce"];
  const on = (k) => (k in picks ? picks[k] : k in saved ? saved[k] : STEP_INFO[k][3]);

  const runNow = () => {
    useStore.getState().closeDialog({ byUser: true });
    openReport({ force: true });
  };
  const forget = () => {
    useStore.getState().forgetFacts(p);
    setPicks({}); // the ticks go back to the saved choice
  };
  const go = () => {
    const pick = {};
    offered.forEach((k) => {
      if (!done[k]) pick[k] = on(k); // disabled (already fetched) boxes are not stored
    });
    try {
      localStorage.setItem(RUN_KEY, JSON.stringify({ ...saved, ...pick }));
    } catch {
      /* storage is off */
    }
    startChain(offered.filter((k) => !done[k] && pick[k]));
  };

  return (
    <Modal title="Land report: what to fetch" busy={st.isBusy}>
      <ParcelLine p={p} />
      <div className="dhint">
        Always included, from the map: the survey details and the map checks (road widening, water bodies,
        groundwater, power lines, burial grounds, flood hazard, TASMAC shops and others).
      </div>
      <div className="rprun">
        <b>Online checks</b> Untick any you do not need now. Each one asks you for a captcha or an OTP.
        <div style={{ marginTop: 8 }}>
          {offered.map((k) => {
            const [name, site, step] = STEP_INFO[k];
            return (
              <label key={k} className="inl" style={{ display: "flex", gap: 8, alignItems: "center", margin: "6px 0" }}>
                <input
                  type="checkbox"
                  className="runpick"
                  data-k={k}
                  checked={done[k] ? true : on(k)}
                  disabled={!!done[k]}
                  onChange={(e) => setPicks((s) => ({ ...s, [k]: e.target.checked }))}
                />
                <span>
                  <b>{name}</b> · {site} · {step}
                  {done[k] && (
                    <>
                      {" "}
                      <span className="dok">
                        {F._saved ? "Saved " + fmtDay(F._saved) : "Already fetched"}
                      </span>
                    </>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        {F._saved ? (
          <div className="dhint">
            Records for this survey were saved on {fmtWhen(F._saved)} and are reused, so no new OTP is needed.{" "}
            <button type="button" className="linkbtn" id="runForget" onClick={forget}>
              Forget them and fetch again
            </button>
          </div>
        ) : null}
        <div className="dhint">
          eservices (Patta, A-Register, TSLR) allows only a few OTPs per mobile number a day. You can also upload a
          Patta you already have with Upload EC / Patta.
        </div>
      </div>
      <div className="ecbtns">
        <button type="button" className="dbtn" id="runGo" onClick={go}>
          Start
        </button>
        <button type="button" className="dbtn link" id="runNow" onClick={runNow}>
          Prepare the report with the records already fetched
        </button>
      </div>
      <DocStatus status={st} />
    </Modal>
  );
}
