// The land-report run: EC and loans (captcha), TNGIS, guideline value, Waqf, then Patta, A-Register or TSLR (OTP),
// one dialog after another, then the report. The map checks come with the plot, so they need no step.
//
// A dialog opened by the chain gets the prop `forReport: true`. When it has finished (or the user chose to
// continue) it calls advance(), which opens the next step or, at the end, the report.
import { useStore } from "../store/useStore.js";
import { openReport } from "../report/openReport.js";

/** Town plots use the TSLR instead of Patta + A-Register. Chennai is all urban; add other towns here. */
const URBAN_DISTRICTS = /chennai/i;
export const isUrban = (p) => URBAN_DISTRICTS.test(p?.district || "");

/** the EC for this plot is already fetched and loan-checked */
export const ecDone = (F, p) =>
  !!(
    F.ec &&
    F.loans &&
    (F.ec.source === "upload" || String(F.ec.survey).trim() === String(p.survey_no).trim())
  );

/** [name, site, what you type, ticked by default] for each step of the "what to fetch" dialog */
export const STEP_INFO = {
  ec: ["EC + loan check", "tnreginet.gov.in", "captcha", true],
  tngis: ["Patta + FMB + ULPIN (TNGIS GI Viewer)", "tngis.tn.gov.in", "login captcha once, no OTP", true],
  gv: ["Guideline value + registration cost", "tnreginet.gov.in (used if TNGIS has none)", "nothing to type", true],
  waqf: ["Waqf Board lands", "tnwb.tn.gov.in", "captcha", true],
  hrce: ["HR&CE temple lands", "hrce.tn.gov.in", "OTP + captcha", false],
  patta: ["Patta / Chitta (owner, extent)", "eservices", "OTP", false],
  areg: ["A-Register (temple / water body / poramboke)", "eservices", "OTP", false],
  tslr: ["TSLR (town land record)", "eservices", "OTP", false],
};
export const RUN_KEY = "pc_report_steps";

/** "Land report · step 2 of 4" for the title of a dialog opened by the chain */
export const stepLabel = (chain) =>
  chain ? `Land report · step ${chain.i + 1} of ${chain.steps.length}` : "Land report";

/** begin a run over these steps (["ec", "tngis", "gv", "waqf", "patta", "areg", "tslr"]) */
export function startChain(steps) {
  useStore.getState().setChain({ steps, i: -1 });
  advance();
}

/** open the next step, or the report when there are none left (or no chain is running) */
export function advance() {
  const s = useStore.getState();
  const chain = s.chain;
  const step = chain?.steps[chain.i + 1];
  if (!chain || !step) {
    s.setChain(null);
    s.closeDialog();
    openReport({ force: true });
    return;
  }
  s.setChain({ ...chain, i: chain.i + 1 });
  if (step === "gv" && s.getFacts(s.parcel).tngis?.guideline) return advance(); // TNGIS already gave the value
  const props = { forReport: true };
  if (step === "gv") s.openDialog("guideline", props);
  else if (step === "patta" || step === "areg") s.openDialog("eservices", { ...props, kind: step });
  else s.openDialog(step, props);
}
