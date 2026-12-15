// One button per sub-division eservices lists for the survey.
export default function SubdivPicker({ survey, list, onPick }) {
  return (
    <>
      <span className="derr">
        Survey {survey} has {list.length} sub-divisions on eservices. Choose the one for this plot.
      </span>
      <div className="drow" style={{ flexWrap: "wrap", gap: "6px", marginTop: "6px" }}>
        {list.map((v) => (
          <button type="button" key={v} className="dbtn link xsubpick" data-v={v} onClick={() => onPick(v)}>
            {v}
          </button>
        ))}
      </div>
    </>
  );
}
