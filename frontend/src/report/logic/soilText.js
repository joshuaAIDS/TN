// Soil (SoilGrids, map server `soil`) in words shared by the plot panel, the report and the AI facts.

/** "Black cotton soil (கரிசல் மண், Vertisols)" */
export const soilName = (s) => `${s.common} (${[s.tamil, s.group].filter(Boolean).join(", ")})`;

/** " for a spot 1.4 km away" when the nearest estimate is not on the plot (built-up areas have none) */
export const soilAway = (s) =>
  s.distance_m > 0
    ? ` for the nearest open ground, ${s.distance_m >= 1000 ? (s.distance_m / 1000).toFixed(1) + " km" : s.distance_m + " m"} away`
    : "";
