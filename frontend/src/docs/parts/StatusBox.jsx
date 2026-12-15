// The dialog status line with custom content, where DocStatus's plain text is not enough.
export default function StatusBox({ children }) {
  return (
    <div id="docStatus" className="dstatus" role="status">
      {children}
    </div>
  );
}
