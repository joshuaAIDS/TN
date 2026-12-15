import { s } from "../ui/s.js";
import { sketchBBox } from "./sketchBBox.js";
import { SKETCH_W, SKETCH_H } from "./sketchSize.js";

// The plot and its neighbours, drawn from the map's own boundaries. `feats0` = GeoJSON features of the
// neighbourhood (from /api/parcels?bbox=...). Pure: returns the shapes to draw.
export function sketchShapes(p, feats0) {
  const { bb, y0, y1 } = sketchBBox(p);
  const feats = [...(feats0 || [])];
  if (!feats.some((f) => f.id === p.id))
    feats.push({ id: p.id, properties: { s: p.survey_no }, geometry: p.geometry });
  const W = SKETCH_W,
    H = SKETCH_H,
    k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  const sx = W / ((bb[2] - bb[0]) * k),
    sy = H / (bb[3] - bb[1]),
    sc = Math.min(sx, sy);
  const X = (x) => (x - bb[0]) * k * sc + (W - (bb[2] - bb[0]) * k * sc) / 2,
    Y = (y) => H - (y - bb[1]) * sc - (H - (bb[3] - bb[1]) * sc) / 2;
  const paths = [],
    labels = [];
  for (const f of feats) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const d = polys
      .map((poly) =>
        poly.map((r) => "M" + r.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join("L") + "Z").join(""),
      )
      .join("");
    const me = f.id === p.id;
    paths.push({ d, me });
    const r0 = polys[0][0];
    let cx = 0,
      cy = 0;
    r0.forEach(([x, y]) => {
      cx += x;
      cy += y;
    });
    cx = X(cx / r0.length);
    cy = Y(cy / r0.length);
    if (cx > 8 && cx < W - 8 && cy > 8 && cy < H - 8)
      labels.push({ x: cx.toFixed(1), y: cy.toFixed(1), me, text: s(f.properties?.s ?? "") });
  }
  return { W, H, paths, labels };
}
