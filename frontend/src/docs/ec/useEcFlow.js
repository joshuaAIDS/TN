// State machine of the EC dialog: lifetime, facts, location lookup, search and the links.
import { useEffect, useRef } from "react";
import { useStore } from "../../store/useStore.js";
import { useDocStatus } from "../Modal.jsx";
import { useLifetime } from "../useLifetime.js";
import { useEcFacts } from "./useEcFacts.js";
import { useEcFinish } from "./useEcFinish.js";
import { useEcLocation } from "./useEcLocation.js";
import { useEcSearch } from "./useEcSearch.js";

export function useEcFlow({ p, forReport, parcel: parcelProp, facts: factsProp, onFacts }) {
  const st = useDocStatus();
  const { mounted, later } = useLifetime();
  const { target, putFacts, reportOpts } = useEcFacts({ p, parcelProp, factsProp, onFacts });
  const { finishForReport, skip } = useEcFinish({ forReport, target, st, mounted, later, reportOpts });
  const loc = useEcLocation({ p, st, mounted });
  const search = useEcSearch({ p, st, mounted, later, target, putFacts, finishForReport, chosen: loc.chosen });

  // open: find the registration office, fill the lists, maybe start the search
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in development
    started.current = true;
    (async () => {
      const { found, picks } = await loc.locate();
      if (!mounted.current) return;
      // If we are sure of the SRO and village, start filling TNREGINET right away: only the captcha is left.
      if (found && search.sv.trim()) search.startSearch(picks || {});
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goUpload = () => {
    useStore.getState().closeDialog({ byUser: true });
    useStore.getState().openDialog("upload", {});
  };

  return { st, loc, search, skip, goUpload };
}
