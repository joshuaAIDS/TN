const SQFT_PER_SQM = 10.7639;
const SQM_PER_ACRE = 4046.86;

/** "12/3" (survey number with its sub-division). */
export const surveyLabel = (p) => `${p.survey_no}${p.subdiv ? "/" + p.subdiv : ""}`;

/** the survey the records were fetched for: the sub-division picked or typed in, else the map's */
export const recordsLabel = (p, f) => surveyLabel(f?.subdiv_used ? { ...p, subdiv: f.subdiv_used } : p);

/** "Survey 12/3, Village" (modal header and PDF file name). */
export const reportTitle = (p, f) => `Survey ${recordsLabel(p, f)}, ${p.village}`;

/** Plot area in sq ft and acres from the map area (m²). */
export const areaUnits = (p) => ({ sqft: p.area_sqm * SQFT_PER_SQM, acres: p.area_sqm / SQM_PER_ACRE });
