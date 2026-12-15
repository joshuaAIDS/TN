// Status line of the eservices dialog: plain (st) or rich (markup), all safe to call after unmount.
import { useEffect, useRef, useState } from "react";
import { useDocStatus } from "../Modal.jsx";

export function useEserviceStatus() {
  const st = useDocStatus();
  const [rich, setRich] = useState(null); // description of a status line with markup (see RichStatus)
  const alive = useRef(false);

  const S = {
    busy: (m) => alive.current && (setRich(null), st.busy(m)),
    clear: () => alive.current && (setRich(null), st.clear()),
    err: (m) => alive.current && (setRich(null), st.err(m)),
    ok: (m) => alive.current && (setRich(null), st.ok(m)),
    rich: (node) => alive.current && (st.clear(), setRich(node)),
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  return { st, rich, S, alive };
}
