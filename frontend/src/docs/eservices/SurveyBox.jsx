// Survey no + sub-division inputs (hidden, not unmounted, when searching by patta number).
export default function SurveyBox({ show, surveyOnly, changeProps }) {
  return (
    <div className="dgrid3" id="xSurveyBox" style={show ? undefined : { display: "none" }}>
      <label>
        Survey number
        <input id="xS" {...changeProps("survey")} />
      </label>
      <label>
        Sub-division
        <input id="xSub" placeholder={surveyOnly ? "- if none" : "If any"} {...changeProps("sub")} />
      </label>
      <span></span>
    </div>
  );
}
