import { ownership } from "./ownership.js";

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** Time (ms) of an EC entry. EC dates come as dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy, dd-Mon-yyyy or ISO; the
 * document number's year ("123/2005") is the fallback. null when neither can be read. */
function entryTime(e) {
  const d = String(e.date || "").trim();
  let m = d.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = d.match(/^(\d{1,2})[- ]([a-z]{3})[a-z]*[- ](\d{4})$/i);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return Date.UTC(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = String(e.doc_no || "").match(/\/((?:19|20)\d{2})\b/);
  return m ? Date.UTC(+m[1], 0, 1) : null;
}

/**
 * Ownership chain from the EC transfers, per survey, oldest first: [{ survey, events: [{ ...entry, compared }] }].
 * `compared` marks the transfer the patta owner was compared with (ownership().last), so the timeline and the
 * owner check always point at the same document. Entries whose date cannot be read keep their EC order at the end.
 */
export function titleChain(f, o = ownership(f)) {
  const groups = new Map();
  o.transfers
    .map((e, i) => ({ e, i, t: entryTime(e) }))
    .sort((a, b) => (a.t ?? Infinity) - (b.t ?? Infinity) || a.i - b.i)
    .forEach(({ e, t }) => {
      const survey = e.survey || f.ec?.survey || "";
      if (!groups.has(survey)) groups.set(survey, []);
      groups.get(survey).push({ ...e, dated: t !== null, compared: e === o.last });
    });
  return [...groups].map(([survey, events]) => ({ survey, events }));
}
