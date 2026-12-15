// A button that downloads a file kept on the server, or prints a record read without one, under a name from `label`.
import { useState } from "react";
import { printHtml, saveFile } from "../../lib/download.js";

export default function SaveButton({ url, html, label, className = "dbtn", title, children }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    setErr("");
    if (!url) return printHtml(label, html);
    setBusy(true);
    try {
      await saveFile(url, label);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={className} disabled={busy} title={title} onClick={save}>
        {busy ? "Downloading…" : children}
      </button>
      {err && (
        <span className="save-err" role="alert">
          {err}
        </span>
      )}
    </>
  );
}
