const pad = (n) => String(n).padStart(2, "0");

/** Report reference, e.g. "LV-20260101-123", dated by the local calendar day like the rest of the page. */
export const reportId = (p, now = new Date()) =>
  `LV-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${p.geometry ? p.id : "DOC" + String(now.getTime()).slice(-5)}`;
