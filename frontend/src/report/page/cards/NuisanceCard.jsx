import { Card } from "../../bodies/ui/Card.jsx";
import { NuisanceBody } from "../../bodies/NuisanceBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function NuisanceCard({ p, c }) {
  return (
    <Card ic="plot" title="Nuisance and pollution" sub="Landfills, dump yards and industrial areas nearby" badge={<StatusTag c={c} />}>
      <NuisanceBody p={p} />
    </Card>
  );
}
