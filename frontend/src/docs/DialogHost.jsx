// Renders the one open dialog. Each dialog is a file `docs/<Name>Dialog.jsx` with a default export, picked from
// KINDS by the store's openDialog(kind, props). Keyed by an open counter, so re-opening a dialog starts it fresh.
// Dialogs load on first use, so they stay out of the first page load.
import { Suspense, lazy } from "react";
import { useStore } from "../store/useStore.js";

const files = import.meta.glob("./*Dialog.jsx");
const loaded = {};
const dialogFor = (kind) => {
  const load = files[`./${KINDS[kind]}.jsx`];
  return load ? (loaded[kind] ??= lazy(load)) : null;
};

export const KINDS = {
  ec: "EcDialog", //               EC + loan check (captcha)           props: forReport, parcel?, facts?
  eservices: "EservicesDialog", // Patta / FMB / A-Register (OTP)      props: kind: "patta"|"fmb"|"areg", forReport
  tslr: "TslrDialog", //           TSLR town land record (OTP)         props: forReport
  tngis: "TngisDialog", //         Patta + FMB + ULPIN from GI Viewer  props: loginOnly, forReport
  guideline: "GuidelineDialog", // guideline value (no captcha)        props: forReport
  waqf: "WaqfDialog", //           Waqf Board lands (captcha)          props: forReport
  hrce: "HrceDialog", //           HR&CE temple lands (OTP + captcha)  props: forReport
  ecourts: "EcourtsDialog", //     court cases by party name (captcha) props: none
  upload: "UploadDialog", //       upload an EC / Patta PDF            props: fromHeader
  apPortal: "ApPortalDialog", //   Andhra Pradesh IGRS / Meebhoomi     props: tab
  runReport: "RunReportDialog", // land report: what to fetch
  tools: "ToolsDialog", //         calculators, converters, lookups     props: tool?
};

export default function DialogHost() {
  const dialog = useStore((s) => s.dialog);
  if (!dialog) return null;
  const Comp = dialogFor(dialog.kind);
  if (!Comp) {
    console.warn(`No dialog component for kind "${dialog.kind}"`);
    return null;
  }
  return (
    <Suspense fallback={null}>
      <Comp key={dialog.n} {...dialog.props} />
    </Suspense>
  );
}
