import { Card } from "../../bodies/ui/Card.jsx";
import { GwBody } from "../../bodies/GwBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function GwCard({ p, c }) {
  return (
    <Card ic="arrow" title="Groundwater" sub="Depth to water at the nearest CGWB wells" badge={<StatusTag c={c} />}>
      <GwBody p={p} />
    </Card>
  );
}
