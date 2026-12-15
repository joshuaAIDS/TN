// Document type: detect automatically / EC / Patta (or 1-B / Adangal in AP).
import { isMultiState, plotIsAP } from "../../lib/stateConfig.js";
import { useStore } from "../../store/useStore.js";

export default function KindRadios({ kind, setKind, parcel = null }) {
  const meta = useStore((s) => s.meta);
  const multi = !parcel && isMultiState(meta);
  const ap = plotIsAP(parcel, meta);
  const kinds = [
    ["auto", "Detect automatically"],
    ["ec", "EC"],
    ["patta", multi ? "Patta / 1-B / Adangal" : ap ? "1-B / Adangal" : "Patta / Chitta"],
  ];
  return (
    <div className="drow">
      <b>Document</b>
      {kinds.map(([v, label]) => (
        <label key={v} className="inl">
          <input type="radio" name="uKind" value={v} checked={kind === v} onChange={() => setKind(v)} /> {label}
        </label>
      ))}
    </div>
  );
}
