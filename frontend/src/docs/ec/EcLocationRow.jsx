// Zone / registration district / SRO / village selects.
import { ListSelect } from "../shared.jsx";

export default function EcLocationRow({ H, dists, sros, villages, sel, auto, onZone, onDistrict, onSro, onVillage }) {
  return (
    <div className="dgrid4">
      <label>
        Zone
        <ListSelect id="eZ" list={H} value={sel.z} auto={auto.z} onChange={onZone} />
      </label>
      <label>
        Registration district
        <ListSelect id="eD" list={dists} value={sel.d} auto={auto.d} onChange={onDistrict} />
      </label>
      <label>
        SRO
        <ListSelect id="eS" list={sros} value={sel.s} auto={auto.s} onChange={onSro} />
      </label>
      <label>
        Village
        <ListSelect id="eV" list={villages} value={sel.v} auto={auto.v} onChange={onVillage} />
      </label>
    </div>
  );
}
