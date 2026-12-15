// The loan verdict and loan table of an EC.
import { ReportButton } from "../shared.jsx";
import LoanTable from "./LoanTable.jsx";
import AllDocsTable from "./AllDocsTable.jsx";

export default function LoanBox({ loans }) {
  if (loans.status === "loading")
    return (
      <div className="dstatus">
        <span className="spin" aria-hidden="true" />
        Checking this EC for loans…
      </div>
    );
  if (loans.status === "error")
    return (
      <>
        <div className="dstatus err">Loan check failed: {loans.message}</div>
        <div className="ecbtns">
          <ReportButton />
        </div>
      </>
    );
  const v = loans.view;
  return (
    <>
      <div className={`loanbox ${v.cls}`}>
        <b>{v.verdict}</b>
        <div className="m">
          Read by {v.method}
          {v.note ? " · " + v.note : ""}. A loan counts as closed only when a receipt or release in this EC names its
          document number. Loans registered before the EC period, or never registered, do not appear.
        </div>
      </div>
      {v.loans.length > 0 && <LoanTable loans={v.loans} />}
      {v.unmatched && (
        <div className="dhint">
          Receipts or releases that name no loan in this EC (they may close an older loan): {v.unmatched}
        </div>
      )}
      <div className="ecbtns">
        <ReportButton />
      </div>
      {v.all.length > 0 && <AllDocsTable all={v.all} />}
    </>
  );
}
