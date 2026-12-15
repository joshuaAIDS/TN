// The EC PDF: download links, the loan check and an embedded viewer.
import LoanBox from "./LoanBox.jsx";

export default function PdfResult({ result }) {
  return (
    <>
      <div className="ecbtns">
        <a className="dbtn" href={result.url} download={result.fname}>
          Download EC PDF
        </a>
        <a className="dbtn link" href={result.url} target="_blank" rel="noreferrer">
          Open in new tab
        </a>
      </div>
      <div id="eLoans">
        <LoanBox loans={result.loans} />
      </div>
      <iframe className="ecview" src={result.url} title="EC" />
    </>
  );
}
