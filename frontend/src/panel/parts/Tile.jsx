import Ico from "./Ico.jsx";
import { TONE_LABEL } from "../../lib/status.js";

/**
 * A "Documents and checks" tile. `tone` colours the icon (lib/status.js); `showTone` also prints the status word,
 * for tiles whose own text does not already say it.
 */
export default function Tile({ id, tone = "", ready = true, showTone = false, icon, title, onClick, disabled, children }) {
  const cls = ["act", ready && "ready", tone && "on", tone].filter(Boolean).join(" ");
  return (
    <button type="button" className={cls} id={id} title={title} onClick={onClick} disabled={disabled}>
      <span className="ic">
        <Ico>{icon}</Ico>
      </span>
      <span>{children}</span>
      {showTone && tone ? <small className="tone">{TONE_LABEL[tone]}</small> : null}
    </button>
  );
}
