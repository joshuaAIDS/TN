// The bottom-right TNGIS GI Viewer login button, and the login check made once shortly after the app loads.
// Shown only when the document service has a GI Viewer login configured.
import { useEffect } from "react";
import { api } from "../lib/api.js";
import { isAP, isMultiState } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import { tngisOnLoad } from "./tngisLogic.js";

const CHECK_DELAY_MS = 800; // after the map's own first requests
const suppressAuto = (meta) => isAP(meta) || isMultiState(meta);

export default function TngisBadge() {
  const meta = useStore((s) => s.meta);
  const parcel = useStore((s) => s.parcel);
  const ap = isAP(meta) || (isMultiState(meta) && parcel?.state !== "TN");
  const configured = useStore((s) => s.tngis.configured);
  const loggedIn = useStore((s) => s.tngis.loggedIn);

  useEffect(() => {
    if (suppressAuto(useStore.getState().meta)) return undefined;
    let live = true;
    const t = setTimeout(() => {
      if (!live || suppressAuto(useStore.getState().meta)) return;
      tngisOnLoad({
        api,
        setTngis: (patch) => live && useStore.getState().setTngis(patch),
        // never on top of a dialog the person has opened meanwhile (it would replace it)
        openLogin: () => {
          if (!live || suppressAuto(useStore.getState().meta)) return undefined;
          if (useStore.getState().dialog) return false;
          useStore.getState().openDialog("tngis", { loginOnly: true });
          return true;
        },
        storage: window.sessionStorage,
      });
    }, CHECK_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, []);

  if (ap || !configured) return null;
  return (
    <button
      type="button"
      id="tngisBadge"
      data-on={loggedIn ? "1" : "0"}
      aria-disabled={loggedIn}
      onClick={() => {
        if (!loggedIn) useStore.getState().openDialog("tngis", { loginOnly: true });
      }}
    >
      {loggedIn ? "TNGIS GI Viewer: logged in" : "Log in to the TNGIS GI Viewer (Patta without OTP)"}
    </button>
  );
}
