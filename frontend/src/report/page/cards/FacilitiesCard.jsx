import { Card } from "../../bodies/ui/Card.jsx";
import { FacilitiesBody } from "../../bodies/FacilitiesBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function FacilitiesCard({ p, f, c }) {
  return (
    <Card ic="plot" title="Nearby government facilities" sub="Schools, colleges and hospitals, then police, fire and taluk offices (TNGIS)" badge={<StatusTag c={c} />}>
      <FacilitiesBody f={f} p={p} />
    </Card>
  );
}
