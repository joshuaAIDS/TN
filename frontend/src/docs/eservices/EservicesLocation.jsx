// "District › Taluk taluk › Village": what is chosen on eservices.
export default function EservicesLocation({ p }) {
  const rc = p.rev_codes || {};
  return (
    <div className="xloc">
      <b>{p.district || ""}</b> › <b>{p.taluk || ""}</b> taluk › <b>{p.village || ""}</b>
      <span className="dhint">
        {rc.district ? `Revenue codes ${rc.district} / ${rc.taluk} / ${rc.village}. ` : ""}These are selected for you
        on eservices.
      </span>
    </div>
  );
}
