// The record that was read (#xResult): FMB download, A-Register view or Patta view.
import { PattaResult, AregResult } from "../PattaResult.jsx";
import { docLabel, fileName } from "../../lib/download.js";

export default function EservicesResult({ result, isFmb, isAreg, p }) {
  return (
    <div id="xResult">
      {result &&
        (isFmb ? (
          result.r.pdf_url ? (
            <div className="ecbtns">
              <a className="dbtn" href={result.r.pdf_url} download={fileName(docLabel("FMB sketch", p))}>
                Download FMB sketch (PDF)
              </a>
              <a className="dbtn link" href={result.r.pdf_url} target="_blank" rel="noreferrer">
                Open in new tab
              </a>
            </div>
          ) : (
            <div className="dhint">The FMB sketch was read, but eservices did not return a PDF to download.</div>
          )
        ) : isAreg ? (
          <AregResult r={result.r} sid={result.sid} label={docLabel("A-Register", p)} />
        ) : (
          <PattaResult r={result.r} sid={result.sid} label={docLabel("Patta", p)} />
        ))}
    </div>
  );
}
