// Mobile number the OTP goes to.
export default function MobileRow({ value, onChange, onEnter }) {
  return (
    <div className="dgrid3">
      <label>
        Mobile number for the OTP
        <input
          id="xM"
          inputMode="numeric"
          maxLength={10}
          placeholder="10 digits"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onEnter()}
        />
      </label>
      <span className="dhint" style={{ gridColumn: "span 2" }}>
        Use your own number. eservices.tn.gov.in sends the OTP to it.
      </span>
    </div>
  );
}
