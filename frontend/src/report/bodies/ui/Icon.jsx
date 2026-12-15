import { ICONS } from "./icons.js";

export function Icon({ n, cls = "" }) {
  return (
    <svg className={`ic ${cls}`} viewBox="0 0 24 24" aria-hidden="true">
      {(ICONS[n] || []).map(({ t, ...a }, i) => (t === "circle" ? <circle key={i} {...a} /> : <path key={i} {...a} />))}
    </svg>
  );
}
