import { Card } from "../../bodies/ui/Card.jsx";
import { WaterBody } from "../../bodies/WaterBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function WaterCard({ p, c }) {
  return (
    <Card ic="plot" title="Water bodies" sub="Tanks, ponds, lakes, rivers and canals on or near the plot" badge={<StatusTag c={c} />}>
      <WaterBody p={p} />
    </Card>
  );
}
