import { stepLabel } from "../chain.js";
import { RunBanner } from "../shared.jsx";

export default function EcRunBanner({ chain, parcelProp, onSkip }) {
  return (
    <RunBanner
      label={chain && !parcelProp ? stepLabel(chain) + " · EC" : "Land report"}
      id="eSkip"
      skipText="Skip the EC and open the report now"
      onSkip={onSkip}
    >
      Type the captcha when it appears. The EC and the loan check run, then the report opens on its own.
    </RunBanner>
  );
}
