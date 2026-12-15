import { Tag } from "../bodies/ui/Tag.jsx";

/** The "Details to confirm" items. */
export function Toc({ items }) {
  if (!items.length) return <div className="m">Nothing specific to confirm from the records checked.</div>;
  return items.map((i, n) => (
    <div className="toc" key={n}>
      <div className="tt">
        <b>{i.title}</b>
        <Tag cls="tint">Record</Tag>
      </div>
      <p>{i.detail}</p>
      {i.source ? <div className="src">Source: {i.source}</div> : null}
    </div>
  ));
}
