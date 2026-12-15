import { Card } from "../../bodies/ui/Card.jsx";
import { ShapeBody } from "../../bodies/ShapeBody.jsx";

export function ShapeCard({ p }) {
  return (
    <Card ic="ruler" title="Plot shape and facing" sub="Shape, size and the traditional Vastu reading">
      <ShapeBody p={p} />
    </Card>
  );
}
