import { advance, stepLabel } from "../chain.js";
import { RunBanner } from "../shared.jsx";

export default function EservicesRunBanner({ chain, isAreg }) {
  const what = isAreg ? "A-Register (temple, water body, poramboke)" : "Patta / Chitta";
  return (
    <RunBanner label={`${stepLabel(chain)} · ${what}`} onSkip={advance}>
      The form is filled for you and the OTP goes to your saved mobile number. Type the OTP; the next step starts on
      its own.
    </RunBanner>
  );
}
