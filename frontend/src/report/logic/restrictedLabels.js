import { RESTRICTED } from "./RESTRICTED.js";

export const restrictedLabels = (A) =>
  (A?.flags || []).map((fl, i) => (RESTRICTED.includes(fl) ? A.labels[i] : null)).filter(Boolean);
