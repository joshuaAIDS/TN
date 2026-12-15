// rows: [[key, value], ...]; rows without a value (undefined, null, false or "") are left out.
export function Kv({ rows }) {
  return (
    <dl className="kv">
      {rows
        .filter((r) => r[1] !== undefined && r[1] !== "" && r[1] !== null && r[1] !== false)
        .map(([k, v], i) => (
          <div key={i}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
}
