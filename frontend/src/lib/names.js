// Hierarchy lists from the document fetcher, and fuzzy name matching (Tamil transliteration:
// Iluppur ~ Illupur, Vilathuppatti ~ Vilathuppatty).

// Hierarchy -> [{label, value, children}]. Fetcher shapes: EC {zone: {label, districts: {code: {label, sros: {code: {label}}}}}}
//                 eservices {district: {label, taluks: {code: {label}}}}
const KIDS = ["children", "districts", "sros", "taluks", "items"];
export function toList(x) {
  if (!x) return [];
  if (Array.isArray(x))
    return x.map((it) =>
      typeof it !== "object"
        ? { label: String(it), value: String(it), children: [] }
        : {
            label: String(it.label ?? it.name ?? it.text ?? it.value ?? it.code),
            value: String(it.value ?? it.code ?? it.label),
            children: toList(KIDS.map((k) => it[k]).find(Boolean)),
          },
    );
  if (typeof x === "object")
    return Object.entries(x)
      .map(([code, v]) =>
        v && typeof v === "object"
          ? {
              label: String(v.label ?? v.name ?? code),
              value: String(v.value ?? v.code ?? code),
              children: toList(KIDS.map((k) => v[k]).find(Boolean)),
            }
          : { label: String(v), value: code, children: [] },
      )
      .sort((a, b) => a.label.localeCompare(b.label));
  return [];
}

/** name reduced for comparison: lower-case letters only, no bracketed parts, y -> i, no doubled letters */
export const nameKey = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z]/g, "")
    .replace(/y/g, "i")
    .replace(/(.)\1+/g, "$1");

/** 0..1 similarity of two place names. */
export function sim(a, b) {
  a = nameKey(a);
  b = nameKey(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.startsWith(b) || b.startsWith(a)) return 0.9;
  const bg = (s) => {
    const m = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      m.set(g, (m.get(g) || 0) + 1);
    }
    return m;
  };
  const A = bg(a),
    B = bg(b);
  let inter = 0;
  A.forEach((n, g) => (inter += Math.min(n, B.get(g) || 0)));
  return (2 * inter) / (a.length + b.length - 2 || 1);
}

export function bestByName(list, name, min = 0.72) {
  let top = null,
    score = 0;
  list.forEach((o) => {
    const s = sim(o.label, name);
    if (s > score) {
      score = s;
      top = o;
    }
  });
  return score >= min ? top : null;
}

/** exact code first (TN revenue codes on the parcel = eservices values: "22", "14" -> "14/Y", "036"), then name */
export function pick(list, code, name) {
  if (code) {
    const c = String(code).trim();
    const hit =
      list.find((o) => o.value === c) ||
      list.find((o) => o.value.split("/")[0] === c) ||
      list.find(
        (o) =>
          /^\d+$/.test(c) &&
          /^\d+/.test(o.value) &&
          parseInt(o.value, 10) === parseInt(c, 10) &&
          o.value.replace(/^\d+/, "") === "",
      );
    if (hit) return hit;
  }
  return name ? bestByName(list, name) : null;
}

/** "ai:claude (claude-sonnet-5-5)" -> "Claude (claude-sonnet-5-5)"; "rules" -> "rules on this computer" */
export const aiLabel = (m) =>
  !m
    ? "–"
    : m === "rules"
      ? "rules on this computer"
      : String(m).replace(
          /^ai:(\w+)/,
          (_, p) => ({ claude: "Claude", gemini: "Gemini", groq: "Groq" })[p] || p,
        );
