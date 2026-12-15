const sameSurvey = (x, p) => String(x).split("/")[0].trim().toUpperCase() === String(p.survey_no).trim().toUpperCase();

/** The EC was searched for another survey than this plot's ("123/2, 124" lists several). */
export const ecSurveyMismatch = (ec, p) =>
  !String(ec.survey)
    .split(/[ ,]+/)
    .filter(Boolean)
    .some((x) => sameSurvey(x, p));

/** The patta lists surveys, none of them this plot's. */
export const pattaSurveyMismatch = (patta, p) => !!((patta.surveys || []).length && !patta.surveys.some((x) => sameSurvey(x, p)));
