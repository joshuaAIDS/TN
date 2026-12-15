import { PropertyOnMap } from "./PropertyOnMap.jsx";
import { PropertyOffMap } from "./PropertyOffMap.jsx";

export function PropertyCard({ p, f, onMap, c }) {
  return onMap ? <PropertyOnMap p={p} f={f} c={c} /> : <PropertyOffMap p={p} c={c} />;
}
