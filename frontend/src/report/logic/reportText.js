import { contradiction } from "./aiConsistency.js";
import { SUMMARY_RULES_FOOTER, summaryDraftedFooter, summaryOffFooter, summaryRejectedFooter } from "./summaryText.js";

/** The drafted summary `j` over the rule text `t`: each field replaces the rule text only when present and non-empty. */
export function mergeSummary(t, j) {
  return {
    headline: j.headline || t.headline,
    summary: j.summary || t.summary,
    to_confirm: j.to_confirm?.length ? j.to_confirm : t.to_confirm,
    next_steps: j.next_steps?.length ? j.next_steps : t.next_steps,
    writtenBy: j.written_by,
    footer: summaryDraftedFooter(j.written_by),
  };
}

/**
 * The wording shown on the page: the rule text `t`, or the drafted summary when it arrived and agrees with the
 * verdict and the checks (`guard` = { verdict, checks }). `ai`: null while pending, {j} when it arrived, {error}.
 */
export function reportText(t, ai, guard) {
  const m = ai?.j ? mergeSummary(t, ai.j) : null;
  const clash = m ? contradiction(guard, m.headline, m.summary, ...m.to_confirm.map((x) => `${x.title}. ${x.detail}`)) : "";
  const use = m && !clash ? m : t;
  const by = clash
    ? summaryRejectedFooter(clash)
    : m
      ? m.footer
      : ai && ai.error !== undefined
        ? summaryOffFooter(ai.error)
        : SUMMARY_RULES_FOOTER;
  return { summary: use.summary, toConfirm: use.to_confirm, nextSteps: use.next_steps, by };
}
