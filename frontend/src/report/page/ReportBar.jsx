import { Icon } from "../bodies/ui/Icon.jsx";

// Brand and the print button (hidden in print and in the modal, which has its own).
export function ReportBar({ onPrint }) {
  return (
    <div className="rbar noprint">
      <div className="brand">
        Plot<span className="slash">Choice</span>
      </div>
      <button type="button" className="btn btn-blue" onClick={onPrint || ((e) => e.currentTarget.ownerDocument.defaultView.print())}>
        <Icon n="down" />
        Download PDF
      </button>
    </div>
  );
}
