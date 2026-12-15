export const nameKey = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\b(s\/o|d\/o|w\/o|son of|daughter of|wife of|mr|mrs|ms|smt|thiru|tmt)\b\.?/g, " ")
    .replace(/[^a-z஀-௿ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
