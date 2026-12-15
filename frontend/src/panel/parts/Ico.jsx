// 24x24 line icon wrapper: pass the <path>/<circle> shapes as children.
export default function Ico({ children }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}
