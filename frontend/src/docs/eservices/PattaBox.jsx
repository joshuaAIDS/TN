// Patta no input (hidden, not unmounted, when searching by survey number).
export default function PattaBox({ show, changeProps }) {
  return (
    <div className="dgrid3" id="xPattaBox" style={show ? undefined : { display: "none" }}>
      <label>
        Patta number
        <input id="xP" {...changeProps("patta")} />
      </label>
      <span></span>
      <span></span>
    </div>
  );
}
