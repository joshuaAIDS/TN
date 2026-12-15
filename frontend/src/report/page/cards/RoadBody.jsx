import { fmtIN as fmt } from "../../../lib/format.js";
import { NotChecked } from "../../bodies/ui/NotChecked.jsx";
import { distanceText } from "../../logic/distanceText.js";

function RoadStatus({ rw }) {
  if (rw.status === "notified")
    return (
      <>
        <div className="alert bad">
          <b>Notified for road acquisition</b>
        </div>
        {(rw.notices || []).map((n, i) => (
          <div className="row" key={i}>
            Survey <b>{n.survey_no}</b> · {n.project || ""} · {n.act_section || ""} · {n.notification_no || ""} (
            {n.date || ""})
            {n.area_to_acquire_m2 ? (
              <>
                {" "}
                · <b>{fmt(n.area_to_acquire_m2)} m²</b> to acquire
              </>
            ) : null}
          </div>
        ))}
      </>
    );
  if (rw.status === "corridor")
    return (
      <>
        <div className="alert warn">
          <b>Inside a highway widening corridor (modelled)</b>
        </div>
        <table className="tb">
          <tbody>
            <tr>
              <th>Road</th>
              <th>From centre line</th>
              <th>Inside 60 m ROW</th>
              <th>Inside 45 m ROW</th>
            </tr>
            {rw.corridor.map((h, i) => (
              <tr key={i}>
                <td>{h.road}</td>
                <td>{h.distance_m} m</td>
                <td>
                  {fmt(h.area_60_m2)} m² ({h.pct_60}%)
                </td>
                <td>{fmt(h.area_45_m2)} m²</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="m">{rw.method || ""}</div>
      </>
    );
  return (
    <>
      <div className="alert good">
        <b>No national-highway widening corridor on this survey</b>
      </div>
      {rw.nearest_nh ? (
        <div className="row">
          Nearest national highway: {rw.nearest_nh.road}, {distanceText(rw.nearest_nh.distance_m)} away
        </div>
      ) : null}
    </>
  );
}

// `source` is the road check's record; it says whether acquisition notices were loaded.
export function RoadBody({ rw, onMap, source }) {
  if (!rw)
    return (
      <NotChecked
        what={
          onMap
            ? "road widening"
            : "road widening, because it needs the plot boundary and this district is not on the map"
        }
      />
    );
  return (
    <>
      <RoadStatus rw={rw} />
      <div className="src">
        Source: {source}. State highways and master-plan roads are not included.
      </div>
    </>
  );
}
