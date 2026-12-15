// A portal's captcha image, the box the person types it into, a "New captcha" link and the submit button.
// Keyed by the caller on each new image, so the typed text starts empty.
import { useState } from "react";

export default function CaptchaForm({ img, label = "Captcha", maxLength = 8, width = 120, submitText, onNew, onGo }) {
  const [txt, setTxt] = useState("");
  return (
    <div className="drow">
      <img src={img} alt="Captcha image" className="capimg" />
      <button type="button" className="linkbtn dhint" onClick={onNew}>
        New captcha
      </button>
      <label>
        {label}
        <input
          autoFocus
          autoComplete="off"
          maxLength={maxLength}
          style={{ width }}
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onGo(txt)}
        />
      </label>
      <button type="button" className="dbtn" onClick={() => onGo(txt)}>
        {submitText}
      </button>
    </div>
  );
}
