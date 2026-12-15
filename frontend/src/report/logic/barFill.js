/** Width % and colour class of a score bar: "na" not done (grey), "z" no points (green), "h" over 60% (red), "" amber. */
export const barFill = (c) => ({
  pct: ((c.pts / c.max) * 100).toFixed(0),
  cls: c.done === false ? "na" : c.pts === 0 ? "z" : c.pts / c.max > 0.6 ? "h" : "",
});
