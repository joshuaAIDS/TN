import { Card } from "../../bodies/ui/Card.jsx";
import { SoilBody } from "../../bodies/SoilBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function SoilCard({ p, c }) {
  return (
    <Card ic="plot" title="Soil type" sub="Soil group and texture from SoilGrids" badge={<StatusTag c={c} />}>
      <SoilBody p={p} />
    </Card>
  );
}
