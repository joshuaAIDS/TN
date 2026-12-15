export function ScoreBlock({ n, level }) {
  return (
    <div className={`score ${level.toLowerCase()}`}>
      <div className="eyebrow">Risk score</div>
      <div className="sn">
        {n}
        <small>/100</small>
      </div>
      <div className="sl">{level} risk</div>
      <div className="sbar">
        <span style={{ width: `${Math.min(100, n)}%` }}></span>
      </div>
    </div>
  );
}
