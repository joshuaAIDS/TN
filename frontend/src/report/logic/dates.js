const DAY = { day: "numeric", month: "short", year: "numeric" };
const DATE_ONLY = /^\d{4}-\d{2}(-\d{2})?$/;

const isDateOnly = (x) => typeof x === "string" && DATE_ONLY.test(x.trim());

/** "5 Mar 2026". A date without a time is read as a calendar day, so it never shifts with the time zone. */
export const dmy = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("en-IN", isDateOnly(iso) ? { ...DAY, timeZone: "UTC" } : DAY);
};

/** "5 Mar 2026, 3:30 pm" for a fetch time; a date recorded without a time is shown without one. */
export const dateTime = (t) => {
  const d = t == null || t === "" ? null : new Date(t);
  if (!d || isNaN(d)) return "time not recorded";
  return isDateOnly(t) ? dmy(t) : d.toLocaleString("en-IN", { ...DAY, hour: "numeric", minute: "2-digit" });
};
