import { useEffect, useState } from "react";
import { sketchBBox } from "./sketch/sketchBBox.js";
import { sketchShapes } from "./sketch/sketchShapes.js";

// "Drawing the plot…" until the neighbouring surveys are fetched, then the SVG; nothing if drawing failed.
export function PlotSketch({ p }) {
  const [shapes, setShapes] = useState(undefined); // undefined = drawing, null = failed
  useEffect(() => {
    if (!p?.geometry) return undefined;
    let live = true;
    const ac = new AbortController();
    (async () => {
      let feats = [];
      try {
        const { bb } = sketchBBox(p);
        const r = await fetch(`/api/parcels?bbox=${bb.join(",")}`, { signal: ac.signal });
        feats = (await r.json()).features || [];
      } catch {
        // offline or refused: draw the plot alone
      }
      if (!live) return;
      try {
        setShapes(sketchShapes(p, feats));
      } catch {
        setShapes(null);
      }
    })();
    return () => {
      live = false;
      ac.abort();
    };
  }, [p]);
  if (shapes === undefined) return <>Drawing the plot…</>;
  if (shapes === null) return null;
  const { W, H, paths, labels } = shapes;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sketch">
      <rect width={W} height={H} className="bg" />
      {paths.map((a, i) => (
        <path key={i} d={a.d} className={a.me ? "me" : "nb"} />
      ))}
      {labels.map((a, i) => (
        <text key={i} x={a.x} y={a.y} className={a.me ? "lme" : "lnb"}>
          {a.text}
        </text>
      ))}
      <g transform={`translate(${W - 28},26)`}>
        <path d="M0,-14 L6,4 L0,0 L-6,4Z" className="na" />
        <text y="16" className="nt">
          N
        </text>
      </g>
    </svg>
  );
}
