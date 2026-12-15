// From / To dates, survey number and sub-division.
export default function EcPeriodRow({ from, setFrom, to, setTo, sv, setSv, sd, setSd, sdRef }) {
  return (
    <div className="dgrid4">
      <label>
        From
        <input type="date" id="eF" value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label>
        To
        <input type="date" id="eT" value={to} onChange={(e) => setTo(e.target.value)} />
      </label>
      <label>
        Survey number
        <input id="eSv" value={sv} onChange={(e) => setSv(e.target.value)} />
      </label>
      <label>
        Sub-division
        <input id="eSd" ref={sdRef} value={sd} placeholder="If any" onChange={(e) => setSd(e.target.value)} />
      </label>
    </div>
  );
}
