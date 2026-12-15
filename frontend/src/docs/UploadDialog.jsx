// Upload an EC or Patta. From the plot panel the plot is known; from the header (fromHeader) the village and
// survey are read from the document and the plot is found on the map. The flow is in ./upload/useUploadFlow.js.
import { Modal, DocStatus } from "./Modal.jsx";
import { isMultiState, plotIsAP } from "../lib/stateConfig.js";
import { useStore } from "../store/useStore.js";
import { ParcelLine } from "./shared.jsx";
import StatusBox from "./parts/StatusBox.jsx";
import { useUploadFlow } from "./upload/useUploadFlow.js";
import KindRadios from "./upload/KindRadios.jsx";
import DocDropZone from "./upload/DocDropZone.jsx";
import ChooseVillage from "./upload/ChooseVillage.jsx";
import UploadResult from "./upload/UploadResult.jsx";

export default function UploadDialog({ fromHeader = false }) {
  const u = useUploadFlow(fromHeader);
  const meta = useStore((s) => s.meta);
  const { st, file, find, result } = u;
  const p0 = fromHeader ? null : u.plot.current;
  const ap = plotIsAP(p0, meta);
  const multi = !p0 && isMultiState(meta);
  return (
    <Modal
      title={multi ? "Upload an EC, Patta or 1-B" : ap ? "Upload an EC, 1-B or Adangal" : "Upload an EC or Patta"}
      busy={st.isBusy}
    >
      {p0 ? (
        <ParcelLine p={p0} />
      ) : (
        <div className="dparcel">
          No plot is selected. The village and survey number are read from the document and the plot is found on the
          map.
        </div>
      )}
      <p className="dhint">
        {multi
          ? "Upload an EC PDF (TNREGINET or IGRS AP), a Tamil Nadu Patta, or an Andhra Pradesh 1-B / Adangal PDF. The document is read, loans are checked, the survey is matched to the plot, and the land report is prepared."
          : ap
            ? "Upload an EC PDF from IGRS AP or a 1-B / Adangal PDF from Meebhoomi. The document is read, an EC is checked for loans, the survey number is compared with the plot, and the land report is prepared."
            : "Upload the EC PDF from tnreginet.gov.in or the Patta from eservices.tn.gov.in. The document is read, an EC is checked for loans, the survey number is compared with the plot, and the land report is prepared."}
      </p>
      <KindRadios kind={u.kind} setKind={u.setKind} parcel={p0} />
      <DocDropZone onPick={u.pick} />
      <div className="dhint" id="uName">
        {file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB` : ""}
      </div>
      <button type="button" className="dbtn" id="uGo" disabled={!file} onClick={u.upload}>
        Upload and read
      </button>
      {u.autoMsg ? (
        <StatusBox>
          <span className="dok">{u.autoMsg}</span>
        </StatusBox>
      ) : (
        <DocStatus status={st} />
      )}
      <div id="uFind">
        {find && (
          <ChooseVillage
            key={find.r.filename + find.doc.village + find.doc.survey}
            find={find}
            st={st}
            mounted={u.mounted}
            onDocOnly={() => u.docOnlyReport(find.doc, find.r)}
            onFound={(parcel) => {
              u.setFind(null);
              u.applyUpload(
                parcel,
                find.r,
                `Plot: survey ${parcel.survey_no}, ${parcel.village} (${parcel.taluk}, ${parcel.district}).`,
              );
            }}
            onPlot={(parcel) => (u.plot.current = parcel)}
          />
        )}
      </div>
      <div id="uResult">{result && <UploadResult res={result} onFetchEC={u.goEC} />}</div>
    </Modal>
  );
}
