import { Card } from "../../bodies/ui/Card.jsx";
import { PowerBody } from "../../bodies/PowerBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function PowerCard({ p, c }) {
  return (
    <Card ic="road" title="HT power lines" sub="Overhead lines and towers over or near the plot" badge={<StatusTag c={c} />}>
      <PowerBody p={p} />
    </Card>
  );
}
