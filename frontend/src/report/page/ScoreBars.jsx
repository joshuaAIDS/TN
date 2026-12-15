import { barFill } from "../logic/barFill.js";

// One bar per score part. Grey when its record was not checked: those points are risk added for the gap.
export function ScoreBars({ cats }) {
  return (
    <div className="bars">
      {cats.map((c) => {
        const { pct, cls } = barFill(c);
        return (
          <div className="bar" key={c.name}>
            <div className="bt">
              <span>{c.name}</span>
              <i>
                {c.note}
                {c.src ? ` · ${c.done ? "from" : "needs"}: ${c.src}` : ""}
              </i>
              <b>
                {c.pts}
                <small>/{c.max}</small>
              </b>
            </div>
            <div className="bk">
              <div style={{ width: `${pct}%` }} className={cls} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
