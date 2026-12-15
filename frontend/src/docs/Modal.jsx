// The document dialog shell. While `busy`, every control in the body is disabled (a <fieldset disabled>).
// Closing it (close button, backdrop or Esc) is "by user", which also stops a running land-report run.
// Focus moves into the dialog on open, Tab stays inside it, and focus returns to where it was on close.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useStore } from "../store/useStore.js";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

const closeByUser = () => useStore.getState().closeDialog({ byUser: true });

/** keep Tab and Shift+Tab inside `box` */
export function trapTab(e, box) {
  if (e.key !== "Tab" || !box) return;
  const items = [...box.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[style*="display: none"]'));
  if (!items.length) return;
  const first = items[0],
    last = items.at(-1);
  if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

export function Modal({ title, children, busy = false, wide = false }) {
  const titleId = useId();
  const boxRef = useRef(null);
  const [opener] = useState(() => document.activeElement); // read before an autoFocus child takes the focus
  useEffect(() => {
    if (!boxRef.current.contains(document.activeElement)) boxRef.current.focus();
    const onKey = (e) => {
      if (e.key === "Escape") closeByUser();
      else trapTab(e, boxRef.current);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus?.();
    };
  }, [opener]);
  return (
    <div id="docModal" style={{ display: "flex" }} onMouseDown={(e) => e.target === e.currentTarget && closeByUser()}>
      <div
        className="box"
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={wide ? { width: 980 } : undefined}
      >
        <div className="hd">
          <b id={titleId}>{title}</b>
          <button type="button" id="docClose" aria-label="Close" onClick={closeByUser}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div id="docBody">
          <fieldset className="docfs" disabled={busy}>
            {children}
          </fieldset>
        </div>
      </div>
    </div>
  );
}

/**
 * Status line under a dialog:
 *   const st = useDocStatus();  st.busy("Sending OTP…")  st.err(msg)  st.ok(msg)  st.text(msg)  st.clear()
 *   <DocStatus status={st} />, and <Modal busy={st.isBusy}>
 */
export function useDocStatus() {
  const [s, set] = useState({ kind: "", msg: "" });
  return useMemo(
    () => ({
      ...s,
      isBusy: s.kind === "busy",
      busy: (msg) => set({ kind: "busy", msg: msg || "Working…" }),
      err: (msg) => set({ kind: "err", msg: String(msg) }),
      ok: (msg) => set({ kind: "ok", msg: String(msg) }),
      text: (msg) => set({ kind: "text", msg: String(msg) }),
      clear: () => set({ kind: "", msg: "" }),
    }),
    [s],
  );
}

export function DocStatus({ status, className = "" }) {
  const { kind, msg } = status;
  return (
    <div id="docStatus" className={`dstatus ${className}`.trim()} role="status">
      {kind === "busy" && (
        <>
          <span className="spin" aria-hidden="true" /> {msg}
        </>
      )}
      {kind === "err" && <span className="derr">{msg}</span>}
      {kind === "ok" && <span className="dok">{msg}</span>}
      {kind === "text" && msg}
    </div>
  );
}
