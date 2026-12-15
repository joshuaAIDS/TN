import { Card } from "../../bodies/ui/Card.jsx";
import { NotChecked } from "../../bodies/ui/NotChecked.jsx";
import { dateTime } from "../../logic/dates.js";
import { StatusTag } from "../StatusTag.jsx";

export function FmbCard({ f, c }) {
  const body = f.fmb ? (
    <>
      <div className="src">
        Source: Survey and Settlement Department{f.fmb.source === "tngis" ? " (via TNGIS GI Viewer)" : ""} · checked{" "}
        {dateTime(f.fmb.when)}
      </div>
      {f.fmb.pdf_url ? (
        <div className="noprint">
          <a className="text-link" href={f.fmb.pdf_url} target="_blank" rel="noreferrer">
            Open the FMB sketch
          </a>
        </div>
      ) : null}
    </>
  ) : (
    <NotChecked what="the FMB sketch was not fetched" />
  );
  return (
    <Card ic="ruler" title="Field measurement sketch" sub="FMB" badge={<StatusTag c={c} />}>
      {body}
    </Card>
  );
}
