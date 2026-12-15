// OTP input + Submit (hidden, not unmounted, until the OTP was requested).
export default function OtpBox({ shown, value, onChange, inputRef, onSubmit }) {
  return (
    <div id="xOtpBox" className="drow" style={shown ? undefined : { display: "none" }}>
      <label>
        OTP
        <input
          id="xOtp"
          ref={inputRef}
          inputMode="numeric"
          maxLength={6}
          placeholder="6 digits"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <button type="button" className="dbtn" id="xOtpGo" onClick={onSubmit}>
        Submit OTP
      </button>
    </div>
  );
}
