// Bounding box (padded) of the plot's outer ring, for the neighbourhood fetch + projection.
export function sketchBBox(p) {
  const ring0 = (p.geometry.type === "Polygon" ? p.geometry.coordinates : p.geometry.coordinates[0])[0];
  let [x0, y0, x1, y1] = [180, 90, -180, -90];
  ring0.forEach(([x, y]) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  });
  const pad = Math.max(x1 - x0, y1 - y0) * 0.9 + 0.0004;
  return { bb: [x0 - pad, y0 - pad, x1 + pad, y1 + pad], y0, y1 };
}
