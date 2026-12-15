// In a land-report run: once the EC and the loan check are done, open the next step or the report.
import { useRef } from "react";
import { useStore } from "../../store/useStore.js";
import { openReport } from "../../report/openReport.js";
import { advance } from "../chain.js";

export function useEcFinish({ forReport, target, st, mounted, later, reportOpts }) {
  const reportAfterEC = useRef(!!forReport);
  const finishForReport = () => {
    if (!reportAfterEC.current || !mounted.current) return;
    reportAfterEC.current = false;
    if (useStore.getState().chain && !target) {
      st.text("EC and loan check done. Opening the next step…");
      later(advance, 900);
      return;
    }
    st.text("EC and loan check done. Opening the land report…");
    later(() => {
      useStore.getState().closeDialog();
      openReport(reportOpts());
    }, 900);
  };
  const skip = () => {
    reportAfterEC.current = false;
    if (useStore.getState().chain && !target) return advance(); // run fully: go on to the next step
    useStore.getState().closeDialog();
    openReport(reportOpts());
  };
  return { finishForReport, skip };
}
