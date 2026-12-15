// Findings that a low point total must not hide. `floor` is the lowest level the report may show.
export const hardStops = (checks) => checks.filter((c) => c.floor).map((c) => ({ id: c.id, label: c.finding, floor: c.floor }));
