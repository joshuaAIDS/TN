import { Card } from "../../bodies/ui/Card.jsx";
import { BurialBody } from "../../bodies/BurialBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function BurialCard({ p, c }) {
  return (
    <Card ic="plot" title="Burial grounds" sub="Cemeteries, burial grounds and crematoria near the plot" badge={<StatusTag c={c} />}>
      <BurialBody p={p} />
    </Card>
  );
}
