export const gvFacts = (f) => {
  if (f.guideline?.status === "success" && f.guideline.best) {
    const b = f.guideline.best;
    return {
      from: "tnreginet",
      text: b.value_british || b.value_metric,
      alt: b.value_metric,
      cls: b.classification,
      eff: b.effective_from,
      survey: b.survey,
      exact: f.guideline.exact_subdiv,
      source: f.guideline.source,
      sd: f.guideline.stamp_duty_pct,
      rf: f.guideline.reg_fee_pct,
    };
  }
  if (f.tngis?.guideline)
    return {
      from: "tngis",
      text: f.tngis.guideline,
      source: "TNGIS GI Viewer (G-Value)",
    };
  return null;
};
