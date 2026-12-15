/** Rate and unit of a guideline value text ("Rs. 1,250 per sq.ft"), with the factor to convert it to a rate per m². */
export const gvParse = (txt) => {
  const m = String(txt || "")
    .replace(/,/g, "")
    .match(
      /(?:rs\.?|₹)?\s*([\d.]+)\s*(?:\/|per)?\s*(sq\.?\s*ft|sq\.?\s*feet|sqft|sq\.?\s*m|sq\.?\s*mt|square\s*met(?:er|re)|acre|hect(?:are)?|cent|are)/i,
    );
  if (!m) return null;
  const u = m[2].toLowerCase().replace(/[\s.]/g, "");
  const perSqm =
    u.startsWith("sqf") || u.startsWith("sqfe")
      ? 10.7639
      : u.startsWith("sqm") || u.startsWith("square")
        ? 1
        : u.startsWith("acre")
          ? 1 / 4046.86
          : u.startsWith("hect")
            ? 1 / 10000
            : u.startsWith("cent")
              ? 1 / 40.4686
              : u === "are"
                ? 1 / 100
                : null;
  return perSqm ? { rate: +m[1], unit: m[2], perSqm } : null;
};
