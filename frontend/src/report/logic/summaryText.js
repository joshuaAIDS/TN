// Wording of the summary paragraph's status: the modal header chip and the "Summary wording" footer.
const FIXED = "The score, checks and verdict are set by fixed rules.";

export const SUMMARY_PENDING_TEXT = "Drafting the summary…";
export const SUMMARY_READY_TEXT = "Summary ready";
export const SUMMARY_OFF_TEXT = "Standard summary wording used";

export const SUMMARY_RULES_FOOTER = `Summary wording: standard rules. ${FIXED}`;
export const summaryOffFooter = (message) =>
  `Summary wording: standard rules (the drafting service was unavailable: ${message}). ${FIXED}`;
export const summaryRejectedFooter = (why) =>
  `Summary wording: standard rules. The drafted text was not used because it disagreed with the verdict (${why}). ${FIXED}`;
export const summaryDraftedFooter = (by) =>
  `Summary wording: drafted by ${by} from the facts in this report; no owner names were sent. ${FIXED}`;

/** Error text for a failed summary request: the server's `detail` when it is a string, else "HTTP <status>". */
export const summaryErrorMessage = (status, j) => (typeof j?.detail === "string" ? j.detail : `HTTP ${status}`);
