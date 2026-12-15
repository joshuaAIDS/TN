// State machine of the upload dialog: read the document, find or choose the plot, store the facts, hand over.
//
// Hand-over to the EC dialog (only one dialog is shown at a time, so this one unmounts):
//   plot on the map      -> openDialog("ec", {forReport: true}); the facts live in the store
//   plot not on the map  -> openDialog("ec", {forReport: true, parcel, facts}); parcel is the stand-in plot (no id,
//                           no geometry) and the EC dialog opens the report with its own copy of the facts.
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api.js";
import { isAP, isMultiState, plotIsAP } from "../../lib/stateConfig.js";
import { useStore } from "../../store/useStore.js";
import { openReport } from "../../report/openReport.js";
import { useDocStatus } from "../Modal.jsx";
import { docPlace, locatePlot, docOnlyParcel, factsFromUpload } from "../uploadLogic.js";
import { readB64 } from "./readB64.js";

const MAX_BYTES = 15 * 1024 * 1024;
const closeByUser = () => useStore.getState().closeDialog({ byUser: true });

export function useUploadFlow(fromHeader) {
  const st = useDocStatus();
  const mounted = useRef(true);
  const timer = useRef(null);
  const plot = useRef(fromHeader ? null : useStore.getState().parcel);
  const [file, setFile] = useState(null);
  const [kind, setKind] = useState("auto");
  const [find, setFind] = useState(null); // {doc, candidates, r}: "Which plot is this?"
  const [result, setResult] = useState(null); // {p, r, foundMsg, hasEC}
  const [autoMsg, setAutoMsg] = useState(null); // "Patta read. Opening the EC search…" replaces the status line

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const pick = (f) => setFile(f || null);

  const isApDoc = (p, r) => {
    const meta = useStore.getState().meta;
    if (p?.state) return plotIsAP(p, meta);
    if (!isMultiState(meta)) return isAP(meta);
    const txt = JSON.stringify(r?.patta || {}).toLowerCase();
    return /\b(1-?b|adangal|meebhoomi|khata|pattadar|mandal|andhra)\b|[\u0C00-\u0C7F]/.test(txt);
  };

  const goEC = () => {
    const ap = plotIsAP(plot.current, useStore.getState().meta);
    closeByUser();
    useStore.getState().openDialog(ap ? "apPortal" : "ec", ap ? { tab: "ec" } : { forReport: true });
  };

  // store what the document says for this plot and show it
  const applyUpload = (p, r, foundMsg = "") => {
    const S = useStore.getState();
    const ap = isApDoc(p, r);
    S.setFact(p, factsFromUpload(r, p));
    const F = S.getFacts(p);
    const hasEC = !!(F.ec && F.loans);
    setResult({ p, r, foundMsg, hasEC });
    if (r.kind === "ec") {
      st.ok(foundMsg || `EC read from ${r.filename}`);
    } else {
      st.ok(foundMsg || `${ap ? "1-B / Adangal" : "Patta"} read from ${r.filename}`);
      if (!hasEC && !ap) {
        // the Patta names the village and survey, so the EC search can start; only the captcha is left
        setAutoMsg(`Patta read. Opening the EC search for survey ${p.survey_no}…`);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => mounted.current && goEC(), 1800);
      }
    }
  };

  // report without a map plot: everything comes from the document
  const docOnlyReport = (doc, r) => {
    const parcel = docOnlyParcel(doc, r);
    const ap = isApDoc(null, r);
    const facts = factsFromUpload(r, parcel);
    if (ap) parcel.state = "AP";
    closeByUser();
    if (r.kind === "patta" && !ap) {
      // the Patta names the revenue village and district: find its SRO and fetch the EC, then the report opens
      useStore.getState().openDialog("ec", { forReport: true, parcel, facts });
      return;
    }
    openReport({ force: true, parcel, facts });
  };

  const upload = async () => {
    if (!file) return;
    if (file.size > MAX_BYTES) return st.err("The file is larger than 15 MB.");
    clearTimeout(timer.current);
    setResult(null);
    setFind(null);
    setAutoMsg(null);
    st.busy("Reading the document…");
    try {
      const r = await api("/api/docs/upload/file", {
        kind,
        filename: file.name,
        data_base64: await readB64(file),
      });
      if (!mounted.current) return;
      st.clear();
      if (plot.current) return applyUpload(plot.current, r);
      // no plot yet -> find it from what the document says
      const doc = docPlace(r);
      st.busy(`Finding ${doc.village || "the village"}, survey ${doc.survey || "(not read)"}, on the map…`);
      const found = await locatePlot(doc);
      if (!mounted.current) return;
      st.clear();
      if (found.parcel) {
        const p = (plot.current = found.parcel);
        return applyUpload(
          p,
          r,
          `Found on the map: survey ${p.survey_no}, ${p.village} (${p.taluk}, ${p.district}).`,
        );
      }
      setFind({ doc, candidates: found.candidates, r });
    } catch (e) {
      if (!mounted.current) return;
      st.err(e.message);
    }
  };

  return {
    ...{ st, mounted, plot, file, pick, kind, setKind },
    ...{ find, setFind, result, autoMsg },
    ...{ applyUpload, docOnlyReport, goEC, upload },
  };
}
