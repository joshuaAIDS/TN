import { dateTime } from "../logic/dates.js";

export function Freshness({ items }) {
  return (
    <div className="fresh" id="freshness">
      <span className="eyebrow">Records checked on</span>
      {items.length ? (
        <ul>
          {items.map((i) => (
            <li key={i.record}>
              <b>{i.name}</b> {dateTime(i.at)}
            </li>
          ))}
        </ul>
      ) : (
        <span className="m">No record has been fetched for this plot yet.</span>
      )}
    </div>
  );
}
