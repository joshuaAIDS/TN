// Where the EC's facts live: the store for a map plot, this component for an off-map one (props.parcel).
import { useRef } from "react";
import { useStore } from "../../store/useStore.js";

export function useEcFacts({ p, parcelProp, factsProp, onFacts }) {
  const target = !!parcelProp; // the plot is not on the map
  const targetFacts = useRef(factsProp || {});
  const putFacts = (patch) => {
    if (target) {
      targetFacts.current = { ...targetFacts.current, ...patch };
      onFacts?.(targetFacts.current);
    } else useStore.getState().setFact(p, patch);
  };
  const reportOpts = () => (target ? { force: true, parcel: p, facts: targetFacts.current } : { force: true });
  return { target, putFacts, reportOpts };
}
