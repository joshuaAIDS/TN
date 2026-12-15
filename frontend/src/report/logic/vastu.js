// Plot shape and facing (map server `shape`) in words, with the traditional Vastu reading of each facing.
// Vastu is a tradition, not a legal, survey or engineering check: every text that uses it says so.

export const DIR_NAME = { N: "North", NE: "North-east", E: "East", SE: "South-east", S: "South", SW: "South-west", W: "West", NW: "North-west" };

/** the traditional reading of a plot whose entrance / road side faces `dir` */
export const FACING = {
  N: { tone: "good", text: "North-facing: traditionally favoured." },
  NE: { tone: "good", text: "North-east-facing: traditionally the most favoured." },
  E: { tone: "good", text: "East-facing: traditionally favoured." },
  NW: { tone: "mid", text: "North-west-facing: traditionally acceptable." },
  W: { tone: "mid", text: "West-facing: traditionally acceptable, often preferred for shops and offices." },
  SE: { tone: "mid", text: "South-east-facing: traditionally acceptable with the right layout." },
  S: { tone: "low", text: "South-facing: traditionally less preferred; many buyers still choose it with the right layout." },
  SW: { tone: "low", text: "South-west-facing: traditionally the least preferred." },
};

export const VASTU_NOTE = "Vastu is a tradition, not a legal, survey or engineering check. Plot shape is from the map outline.";

const SHOW_TILT_DEG = 5; // tilts smaller than this are drawing noise, not worth a mention
const TILTED_DEG = 15; // from here the corners, not the sides, point at the compass directions
const LONG_ASPECT = 2; // length : width beyond which a rectangle is "long and narrow"

const m = (x) => `${Math.round(x)} m`;

/** "Rectangle, about 31 m × 14 m" */
export const shapeSummary = (s) => `${s.label}, about ${m(s.length_m)} × ${m(s.width_m)}`;

/** "sides face E, S, W and N (20° off north)" */
export function sidesText(s) {
  const f = s.sides.map((x) => x.faces);
  const list = f.length > 1 ? `${f.slice(0, -1).join(", ")} and ${f[f.length - 1]}` : f.join("");
  return `Sides face ${list}${s.tilt_deg >= SHOW_TILT_DEG ? ` (${Math.round(s.tilt_deg)}° off north)` : ""}`;
}

/** traditional notes on the shape itself */
export function shapeNotes(s) {
  const out = [];
  if (s.label === "Square") out.push("Square: traditionally the most preferred shape.");
  else if (s.label === "Rectangle")
    out.push(s.aspect && s.aspect > LONG_ASPECT ? `Long and narrow (${s.aspect.toFixed(1)} : 1): traditionally less preferred than up to ${LONG_ASPECT} : 1.` : "Rectangle: a traditionally preferred shape.");
  else if (s.label === "Nearly rectangular") out.push("Nearly rectangular: traditionally, which corner is cut or extended matters (a north-east extension is welcome, a cut there is not).");
  else if (s.label === "Triangular") out.push("Triangular: traditionally avoided for a house.");
  else out.push(`Irregular (${s.corners} corners): traditionally avoided or squared off before building.`);
  if (s.tilt_deg >= TILTED_DEG) out.push("The sides are well off the compass directions, so the corners face north, east, south and west: traditionally less preferred.");
  return out;
}

/** the facing to show first: the likely road side, else the north-most side */
export const defaultFront = (s) => s.likely_front || s.sides?.[0]?.faces || "N";
