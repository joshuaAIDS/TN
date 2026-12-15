import { ownership } from "../logic.js";
import { nOf } from "../logic/plural.js";
import { Kv } from "./ui/Kv.jsx";
import { NotChecked } from "./ui/NotChecked.jsx";
import { s } from "./ui/s.js";
import { TitleTimeline } from "./TitleTimeline.jsx";

export function OwnershipBody({ f }) {
  const o = ownership(f);
  if (!f.patta && !f.ec)
    return <NotChecked what="ownership, because neither the patta (current owner) nor the EC (owner history) was read" />;
  return (
    <>
      <Kv
        rows={[
          [
            "Owner as per patta",
            o.pattaOwner ? s(o.pattaOwner) : f.patta ? "Not read from the patta" : "Patta not checked",
          ],
          [
            "Latest transfer in EC",
            o.last ? (
              <>
                {`${s(o.last.nature)} ${s(o.last.doc_no)} (${s(o.last.date || "")}): ${s(o.last.executant || "?")} → `}
                <b>{s(o.last.claimant || "?")}</b>
              </>
            ) : f.ec ? (
              o.transfers.length ? (
                `${nOf(o.transfers.length, "transfer")} found, but the names were not read`
              ) : (
                "No sale, gift or settlement in this EC"
              )
            ) : (
              "EC not checked"
            ),
          ],
          [
            "Patta and EC agree",
            o.match === null ? (
              "–"
            ) : o.match ? (
              "Yes: the patta owner is the buyer in the latest transfer"
            ) : (
              <b>No: the patta owner is not the buyer in the latest EC transfer</b>
            ),
          ],
        ]}
      />
      {o.match === false ? (
        <div className="alert bad">
          <b>Owner mismatch.</b> The patta is in a different name from the latest buyer in the EC. The patta may not be
          updated (mutation pending), or a sale is not registered. Confirm before paying.
        </div>
      ) : null}
      {o.transfers.length ? <TitleTimeline f={f} o={o} /> : null}
      {f.ec && o.transfers.length && !o.named.length ? (
        <div className="nc">
          <b>Names not read.</b> The EC lists {nOf(o.transfers.length, "transfer")}, but the party names were not read. Read them
          from the EC PDF.
        </div>
      ) : null}
      <div className="m">Owner names appear only in this report. They are not sent to the service that drafts the summary.</div>
    </>
  );
}
