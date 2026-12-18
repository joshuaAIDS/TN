import { CLEAR, ADVERSE, CONFIRM, NOT_CHECKED } from "./checkStatus.js";
import { resolveChecks, byId } from "./checks.js";
import { hardStops } from "./hardStops.js";
import { verdict } from "./verdict.js";
import { THRESHOLDS, LEVEL_RANK } from "./scoreConfig.js";

// Points per score part, read from the resolved checks. The rules are written out in scoreConfig.js.
function encumbrancePart({ encumbrance: E }) {
  const { loansRead, fetched, open, unmatched, nil } = E.data;
  if (loansRead)
    return {
      pts: open ? Math.min(30, 20 + 5 * (open - 1)) : unmatched || nil ? 3 : 0,
      note: open ? `${open} open loan${open > 1 ? "s" : ""}` : nil ? "nil EC" : "no open loan",
    };
  return fetched ? { pts: 10, note: "loan check not done" } : { pts: 15, note: "EC not fetched" };
}

function roadPart({ road, ht_line: H }) {
  let pts = 10,
    note = "not checked";
  if (road.status === ADVERSE) [pts, note] = [30, "notified for acquisition"];
  else if (road.status === CONFIRM) [pts, note] = [Math.min(28, 12 + Math.round(road.data.pct * 0.16)), `${road.data.pct}% inside NH corridor`];
  else if (road.status === CLEAR) [pts, note] = [0, "clear"];
  const add = (n) => (note === "clear" ? "" : note + "; ") + n;
  if (H.data.crosses && pts < 25) [pts, note] = [25, add("HT power line over the plot")];
  else if (H.data.corridor && pts < 18) [pts, note] = [18, add("inside HT line corridor")];
  return { pts, note };
}

function titlePart({ owner_match: O, patta, classification: A, water: W, waqf: Q, hrce: H, burial: B }) {
  const match = O.data.match;
  const read = patta.status !== NOT_CHECKED;
  let pts = match === false ? 15 : read ? 0 : 10;
  let note = match === false ? "owner differs from EC" : match ? "owner matches EC" : read ? "patta read" : "patta not fetched";
  if (A.status === ADVERSE) [pts, note] = [20, A.data.scoreNote];
  // The map is a warning; the A-Register / TSLR is the government record and wins.
  if (W.data.big && !W.data.isPrivate && pts < 20) [pts, note] = [20, "plot overlaps a water body on the map"];
  else if (W.data.inside && pts < 8)
    [pts, note] = [
      8,
      note +
        (W.data.isPrivate
          ? "; water body overlap on the map, but the A-Register shows private land"
          : "; small water body overlap on the map"),
    ];
  else if (W.data.near && pts < 8) [pts, note] = [8, note + `; within ${W.data.nearM} m of a water body`];
  if (Q.status === ADVERSE && pts < 20) [pts, note] = [20, "listed in the Waqf Board lands list"];
  else if (Q.status === CONFIRM && pts < 8) [pts, note] = [8, note + "; possible Waqf land entry"];
  if (H?.status === ADVERSE && pts < 20) [pts, note] = [20, "listed in the HR&CE temple lands register"];
  else if (H?.status === CONFIRM && pts < 8) [pts, note] = [8, note + "; possible HR&CE temple land entry"];
  if (B.data.big && !B.data.isPrivate && pts < 20) [pts, note] = [20, "plot overlaps a burial ground on the map"];
  else if (B.data.inside && pts < 8) [pts, note] = [8, note + "; burial ground overlap on the map"];
  return { pts, note };
}

const PARTS = [
  { name: "Encumbrance", max: 30, src: "Encumbrance certificate", part: encumbrancePart, done: (C) => C.encumbrance.data.loansRead },
  { name: "Road widening / HT line", max: 30, src: "TNGIS map + NH / HT line layers", part: roadPart, done: (C) => C.road.status !== NOT_CHECKED },
  { name: "Title / Patta", max: 20, src: "Patta / A-Register / Waqf & HR&CE lists / map layers", part: titlePart, done: (C) => C.patta.status !== NOT_CHECKED },
  {
    name: "Boundary / FMB",
    max: 10,
    src: "FMB sketch",
    part: ({ fmb }) => (fmb.status === CLEAR ? { pts: 0, note: "FMB fetched" } : { pts: 5, note: "FMB not fetched" }),
    done: (C) => C.fmb.status === CLEAR,
  },
  {
    name: "EC coverage",
    max: 10,
    src: "Encumbrance certificate",
    part: ({ ec_coverage: V }) => {
      if (V.status === NOT_CHECKED) return { pts: 10, note: "no EC" };
      const y = V.data.years;
      return { pts: y >= 30 ? 0 : y >= 13 ? 3 : 6, note: `${y} years searched` };
    },
    done: (C) => C.ec_coverage.status !== NOT_CHECKED,
  },
];

/** Risk score, level, hard stops and verdict. */
export function score(p, f, checks = resolveChecks(p, f)) {
  const C = byId(checks);
  const cats = PARTS.map(({ name, max, src, part, done }) => ({ name, max, ...part(C), src, done: !!done(C) }));
  const total = cats.reduce((a, c) => a + c.pts, 0);
  const baseLevel = total >= THRESHOLDS.high ? "HIGH" : total >= THRESHOLDS.medium ? "MEDIUM" : "LOW";
  const stops = hardStops(checks);
  const level = stops.reduce((lv, s) => (LEVEL_RANK[s.floor] > LEVEL_RANK[lv] ? s.floor : lv), baseLevel);
  const checksDone = cats.filter((c) => c.done).length;
  return {
    cats,
    total,
    level,
    baseLevel,
    hardStops: stops,
    checksDone,
    checksTotal: cats.length,
    incomplete: checksDone < cats.length,
    checks,
    verdict: verdict(checks, level, stops),
  };
}
