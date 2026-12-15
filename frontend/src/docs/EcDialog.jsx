// Encumbrance Certificate dialog.
//
// Props (all optional):
//   forReport  opened by the land-report run: once the EC and the loan check are done it opens the next step or
//              the report.
//   parcel     an EC for a plot that is NOT on the map (made from an uploaded Patta). Then the facts do not go
//              to the store: they live in the dialog, start from `facts` and every change is handed to
//              `onFacts(newFactsObject)`; the finished report opens with {force, parcel, facts}.
//   facts      initial facts object for that off-map plot ({} if omitted).
//   onFacts    optional callback (facts) => void, called with the full facts object after each change.
// The parts are in ./ec/ (EcBody is the layout, useEcFlow the state machine).
import { useEffect } from "react";
import { useStore } from "../store/useStore.js";
import EcBody from "./ec/EcBody.jsx";

export default function EcDialog(props) {
  const current = useStore((s) => s.parcel);
  const p = props.parcel || current;
  useEffect(() => {
    if (!p) useStore.getState().closeDialog();
  }, [p]);
  if (!p) return null;
  return <EcBody {...props} p={p} />;
}
