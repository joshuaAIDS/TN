import { Card } from "../../bodies/ui/Card.jsx";
import { NearbyBody } from "../../bodies/NearbyBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function NearbyCard({ p, c }) {
  return (
    <Card ic="plot" title="Location and connectivity" sub="Nearest schools, hospitals, transport and IT parks" badge={<StatusTag c={c} />}>
      <NearbyBody p={p} />
    </Card>
  );
}
