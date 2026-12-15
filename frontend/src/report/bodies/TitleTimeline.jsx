import { titleChain } from "../logic/titleChain.js";
import { s } from "./ui/s.js";

// Ownership chain from the EC, oldest first, one timeline per survey. `o` is ownership(f).
export function TitleTimeline({ f, o }) {
  const match = o.match;
  return titleChain(f, o).map(({ survey, events }) => (
    <div className="chain" key={survey}>
      <h4>Ownership chain from the EC{survey ? ` · survey ${survey}` : ""}</h4>
      <ol className="tl">
        {events.map((e, i) => (
          <li key={i} className={e.compared ? (match === false ? "cmp bad" : match ? "cmp ok" : "cmp") : ""}>
            <div className="tw">
              {s(e.date) || "Date not read"}
              {e.doc_no ? <small>Doc {s(e.doc_no)}</small> : null}
            </div>
            <div className="td">
              <b>{s(e.nature) || "Transfer"}</b>
              <span>
                {s(e.executant || "Name not read")} → {s(e.claimant || "Name not read")}
              </span>
              {e.compared ? (
                <span className="tn">
                  {match === false
                    ? "Latest transfer: the buyer differs from the patta owner"
                    : match
                      ? "Latest transfer: the buyer matches the patta owner"
                      : "Latest transfer"}
                </span>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  ));
}
