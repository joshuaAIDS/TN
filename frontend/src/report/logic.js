// Pure logic of the land report (no React, no DOM): plain data and plain text for the components.
export { score } from "./logic/score.js";
export { RESTRICTED } from "./logic/RESTRICTED.js";
export { restrictedLabels } from "./logic/restrictedLabels.js";
export { years } from "./logic/years.js";
export { dmy, dateTime } from "./logic/dates.js";
export { distanceText } from "./logic/distanceText.js";
export { factsForAI } from "./logic/factsForAI.js";
export { ruleText } from "./logic/ruleText.js";
export { gvParse } from "./logic/gvParse.js";
export { gvFacts } from "./logic/gvFacts.js";
export { TRANSFER } from "./logic/TRANSFER.js";
export { nameKey } from "./logic/nameKey.js";
export { namesMatch } from "./logic/namesMatch.js";
export { ownership } from "./logic/ownership.js";
export { NEAR_ORDER } from "./logic/NEAR_ORDER.js";
export { FAC_RANK } from "./logic/FAC_RANK.js";
export { checklists } from "./logic/checklists.js";
export { resolveChecks, byId, redFlags, freshness, notCovered, registerCheck } from "./logic/checks.js";
export { verdict, VERDICTS, VERDICT_RULES } from "./logic/verdict.js";
export { reportId } from "./logic/reportId.js";
export { reportModel } from "./logic/reportModel.js";
export { ecSurveyMismatch, pattaSurveyMismatch } from "./logic/surveyMismatch.js";
export { surveyLabel, reportTitle, areaUnits } from "./logic/plot.js";
export { barFill } from "./logic/barFill.js";
export { summaryRequest } from "./logic/summaryRequest.js";
export { mergeSummary, reportText } from "./logic/reportText.js";
export {
  summaryErrorMessage,
  SUMMARY_OFF_TEXT,
  SUMMARY_PENDING_TEXT,
  SUMMARY_READY_TEXT,
  SUMMARY_RULES_FOOTER,
  summaryOffFooter,
} from "./logic/summaryText.js";
