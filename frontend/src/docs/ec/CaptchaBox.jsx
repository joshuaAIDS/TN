// The TNREGINET captcha image, its input and Submit. Hidden, not unmounted, until a captcha arrives.
export default function CaptchaBox({ cap, setCap, inputRef, onSubmit }) {
  return (
    <div id="eCapBox" style={{ display: cap.visible ? "" : "none" }} className="drow">
      {cap.img && <img id="eCap" alt="Captcha image" src={"data:image/png;base64," + cap.img} />}
      <label>
        Captcha
        <input
          id="eCapTxt"
          ref={inputRef}
          autoComplete="off"
          value={cap.text}
          onChange={(e) => setCap((c) => ({ ...c, text: e.target.value }))}
          onKeyDown={(e) => e.key === "Enter" && onSubmit()}
        />
      </label>
      <button type="button" className="dbtn" id="eCapGo" onClick={onSubmit}>
        Submit
      </button>
    </div>
  );
}
