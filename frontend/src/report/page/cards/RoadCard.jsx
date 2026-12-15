import { Card } from "../../bodies/ui/Card.jsx";
import { StatusTag } from "../StatusTag.jsx";
import { RoadBody } from "./RoadBody.jsx";

export function RoadCard({ p, c }) {
  return (
    <Card ic="road" title="Road widening check" sub="National highways: widening corridor model" badge={<StatusTag c={c} />}>
      <RoadBody rw={p.road_widening} onMap={!!p.geometry} source={c.source} />
    </Card>
  );
}
