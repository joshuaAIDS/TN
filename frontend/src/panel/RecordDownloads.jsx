// "Download records": save the patta, FMB, A-Register and EC already fetched for this plot.
import { docLabel } from "../lib/download.js";
import SaveButton from "../docs/parts/SaveButton.jsx";
import { downloadable } from "./recordDownloads.js";

export default function RecordDownloads({ p, facts }) {
  const docs = downloadable(facts);
  if (!docs.length) return null;
  const plot = { ...p, subdiv: facts.subdiv_used || p.subdiv };
  return (
    <div id="iDownloads">
      <div className="actions-title">Download records</div>
      <div className="dl-row">
        {docs.map((d) => (
          <SaveButton
            key={d.id}
            url={d.url}
            html={d.html}
            label={docLabel(d.what, plot)}
            className="dl-btn"
            title={d.url ? `Download the ${d.what}` : `Save the ${d.what} details as a PDF`}
          >
            {d.what}
          </SaveButton>
        ))}
      </div>
    </div>
  );
}
