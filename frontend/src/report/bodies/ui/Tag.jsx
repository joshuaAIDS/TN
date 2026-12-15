export function Tag({ cls = "", children }) {
  return <span className={`tag ${cls}`}>{children}</span>;
}
