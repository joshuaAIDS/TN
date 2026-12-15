// Status line with markup: rich = {kind: "otp", who, r} | {kind: "subdivs", survey, list} | {kind: "next", text}.
import StatusBox from "../parts/StatusBox.jsx";
import OtpNotice from "./OtpNotice.jsx";
import SubdivPicker from "./SubdivPicker.jsx";

export default function RichStatus({ rich, onPickSub }) {
  return (
    <StatusBox>
      {rich.kind === "otp" && <OtpNotice who={rich.who} r={rich.r} />}
      {rich.kind === "subdivs" && <SubdivPicker survey={rich.survey} list={rich.list} onPick={onPickSub} />}
      {rich.kind === "next" && <span className="dok">{rich.text}</span>}
    </StatusBox>
  );
}
