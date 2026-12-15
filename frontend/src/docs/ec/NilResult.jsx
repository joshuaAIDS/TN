// A "Nil EC": no registered documents in the period.
import { ReportButton } from "../shared.jsx";

export default function NilResult({ result }) {
  return (
    <>
      <div className="ecnil">
        <b>Nil EC</b> · TNREGINET: “{result.message}”
      </div>
      <div className="dhint">
        No registered documents (sale, mortgage, lease and others) were found for survey <b>{result.survey}</b> in{" "}
        <b>{result.village}</b> between <b>{result.from}</b> and <b>{result.to}</b>, so no loans appear in this
        period. Check that the SRO and village are right before relying on it. A nil result can also mean the land is
        registered under a different village or SRO name.
      </div>
      <div className="ecbtns">
        <ReportButton />
      </div>
    </>
  );
}
