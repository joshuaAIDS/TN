// The land-report preview modal. The report is rendered through a portal into an <iframe>, so report.css and the
// map page's styles cannot leak into each other. "Open in new window" copies the iframe's serialised document;
// "Download PDF" prints the iframe window.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../store/useStore.js";
import { Icon } from "./bodies.jsx";
import {
  reportModel,
  reportTitle,
  summaryRequest,
  summaryErrorMessage,
  SUMMARY_OFF_TEXT,
  SUMMARY_PENDING_TEXT,
  SUMMARY_READY_TEXT,
} from "./logic.js";
import ReportPage from "./ReportPage.jsx";
import { SECTIONS, soloCss, originalDocs } from "./sections.js";
import { docLabel, fileName } from "../lib/download.js";
import css from "../styles/reportCssText.js";

const escHtml = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Skeleton document of the iframe: the report CSS inlined and an empty body for the portal. */
export function frameDocument(docTitle) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${escHtml(location.origin)}/">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(docTitle)}</title>
<style>${css}</style></head><body class="reportOpen inModal"></body></html>`;
}

// The new window has no React, so its "Download PDF" button is wired by this inline script.
const SNAPSHOT_SCRIPT = `(function(){var b=document.querySelector(".rbar .btn-blue");if(b)b.onclick=function(){window.print()};})();`;

/** Serialised report document without the `inModal` class (which hides the report bar), plus the print script. */
export function snapshot(doc) {
  if (!doc || !doc.documentElement) return "";
  const root = doc.documentElement.cloneNode(true);
  const body = root.querySelector("body");
  if (!body) return "";
  body.classList.remove("inModal");
  const sc = doc.createElement("script");
  sc.textContent = SNAPSHOT_SCRIPT;
  body.appendChild(sc);
  return "<!doctype html>\n" + root.outerHTML;
}

const keyDocs = new WeakSet();
let seq = 0;
const ids = new WeakMap();
const idOf = (o) => {
  if (!ids.has(o)) ids.set(o, ++seq);
  return ids.get(o);
};

function ReportModal({ report }) {
  const { parcel: p, facts } = report;
  const [now] = useState(() => new Date()); // date and LV-<date>-<id> are fixed for this open
  const title = reportTitle(p, facts);
  const docTitle = `PlotChoice land report, ${title}`;
  const frameRef = useRef(null);
  const [body, setBody] = useState(null); // iframe <body>, once loaded
  const [ai, setAi] = useState(null); // null | {j} | {error}
  const [srcDoc] = useState(() => frameDocument(docTitle));
  const titleTimer = useRef(null);
  const oldTitle = useRef(null);

  const close = useCallback(() => useStore.getState().setReport(null), []);

  useEffect(() => {
    document.body.classList.add("rmOpen");
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("rmOpen");
      document.removeEventListener("keydown", onKey);
    };
  }, [close]);

  // Runs on mount and on every load event: some browsers replace the initial about:blank document once after
  // insertion, and the skeleton must then be written again.
  const prepare = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    if (!doc.body || !doc.body.classList.contains("reportOpen")) {
      doc.open();
      doc.write(srcDoc);
      doc.close();
    }
    if (!doc.body) return;
    if (!keyDocs.has(doc)) {
      keyDocs.add(doc);
      doc.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") close();
      });
    }
    setBody(doc.body);
  }, [close, srcDoc]);
  useEffect(() => {
    prepare();
  }, [prepare]);

  // Cancelled when the report is closed or replaced (a new report is a new mount).
  useEffect(() => {
    const ac = new AbortController();
    const model = reportModel(p, facts, now);
    (async () => {
      try {
        const r = await fetch("/api/docs/report/summary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(summaryRequest(p, model.f, model.sc)),
          signal: ac.signal,
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(summaryErrorMessage(r.status, j));
        if (!ac.signal.aborted) setAi({ j });
      } catch (e) {
        if (ac.signal.aborted) return;
        setAi({ error: e.message });
      }
    })();
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restore the tab title even when the modal closes within a second of printing.
  useEffect(
    () => () => {
      if (titleTimer.current) {
        clearTimeout(titleTimer.current);
        if (oldTitle.current !== null) document.title = oldTitle.current;
      }
    },
    [],
  );

  const openWindow = () => {
    const html = snapshot(frameRef.current?.contentDocument);
    if (!html) return;
    const w = window.open("", "_blank");
    if (!w) {
      alert("The browser blocked the new window. Allow pop-ups for this page and try again.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  // Prints the iframe. `solo` = a section id: only the title block, that section and the disclaimer are printed.
  const printFrame = (solo = null, label = "") => {
    const fw = frameRef.current?.contentWindow;
    const doc = frameRef.current?.contentDocument;
    if (!fw || !doc) return;
    let st = null;
    if (solo) {
      st = doc.createElement("style");
      st.textContent = soloCss(solo);
      doc.head.appendChild(st);
      const drop = () => {
        st.remove();
        fw.removeEventListener("afterprint", drop);
      };
      fw.addEventListener("afterprint", drop);
    }
    const old = titleTimer.current ? oldTitle.current : document.title;
    oldTitle.current = old;
    document.title = solo ? `${docTitle}, ${label}` : docTitle; // Chrome suggests this as the PDF file name
    fw.focus();
    fw.print();
    clearTimeout(titleTimer.current);
    titleTimer.current = setTimeout(() => {
      document.title = old;
      titleTimer.current = null;
    }, 1000);
  };
  const downloadPdf = () => printFrame();

  // "Download separately": the portal PDFs, and each report section that is on the page
  const [menu, setMenu] = useState(false);
  const docs = originalDocs(facts || {});
  const present = menu
    ? SECTIONS.filter((s) => frameRef.current?.contentDocument?.querySelector(`[data-sec="${s.id}"]`))
    : [];
  const menuRef = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e) => {
      if (!menuRef.current?.contains(e.target)) setMenu(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menu]);
  const pickSection = (s) => {
    setMenu(false);
    printFrame(s.id, s.label);
  };

  const aiCls = ai?.j ? "rm-ai done" : ai ? "rm-ai off" : "rm-ai";
  const aiText = ai?.j ? SUMMARY_READY_TEXT : ai ? SUMMARY_OFF_TEXT : SUMMARY_PENDING_TEXT;

  return (
    <div
      id="rModal"
      style={{ display: "flex" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="rm-box" role="dialog" aria-modal="true" aria-labelledby="rmTitle">
        <div className="rm-head">
          <div className="rm-t">
            <div className="rm-brand">
              Plot<span>Choice</span>
            </div>
            <div className="rm-sub">
              <span className="rm-eb">Land report</span> <span id="rmTitle">{title}</span>
            </div>
          </div>
          <span className={aiCls} id="rmAi" title={ai?.error}>
            {aiText}
          </span>
          <button type="button" className="rm-btn line" id="rmOpen" onClick={openWindow}>
            <Icon n="open" />
            Open in new window
          </button>
          <div className="rm-menu" ref={menuRef}>
            <button
              type="button"
              className="rm-btn line"
              id="rmSep"
              aria-haspopup="true"
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
            >
              <Icon n="down" />
              Download separately
            </button>
            {menu && (
              <div className="rm-pop" role="menu" aria-label="Download separately">
                {docs.length > 0 && (
                  <>
                    <div className="rm-ph">Original documents</div>
                    {docs.map((d) => (
                      <a
                        key={d.id}
                        role="menuitem"
                        className="rm-pi"
                        href={d.url}
                        download={fileName(docLabel(d.label.replace(/\s*\(PDF\)$/, ""), p))}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setMenu(false)}
                      >
                        {d.label}
                      </a>
                    ))}
                  </>
                )}
                {[
                  ["records", "Report sections: records"],
                  ["site", "Report sections: site checks"],
                ].map(([g, head]) => {
                  const list = present.filter((s) => s.group === g);
                  return list.length ? (
                    <div key={g}>
                      <div className="rm-ph">{head}</div>
                      {list.map((s) => (
                        <button key={s.id} type="button" role="menuitem" className="rm-pi" onClick={() => pickSection(s)}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                  ) : null;
                })}
                <div className="rm-pn">Each section opens the print dialog. Choose “Save as PDF”.</div>
              </div>
            )}
          </div>
          <button type="button" className="rm-btn blue" id="rmPdf" onClick={downloadPdf}>
            <Icon n="down" />
            Download PDF
          </button>
          <button type="button" className="rm-x" id="rmClose" aria-label="Close" onClick={close}>
            <Icon n="close" />
          </button>
        </div>
        <iframe id="rmFrame" title="Land report preview" ref={frameRef} onLoad={prepare} />
      </div>
      {body ? createPortal(<ReportPage parcel={p} facts={facts} now={now} ai={ai} />, body) : null}
    </div>
  );
}

export default function LandReportHost() {
  const report = useStore((s) => s.report);
  if (!report) return null;
  // A new report object (reopened, or another plot) remounts: new iframe, new clock, new summary request.
  return <ReportModal key={idOf(report)} report={report} />;
}
