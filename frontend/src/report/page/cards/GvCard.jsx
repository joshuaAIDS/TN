import { Card } from "../../bodies/ui/Card.jsx";
import { GvBody } from "../../bodies/GvBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function GvCard({ p, f, c }) {
  return (
    <Card ic="coin" title="Guideline value and registration cost" sub="Government rate for this survey" badge={<StatusTag c={c} />}>
      <GvBody p={p} f={f} />
    </Card>
  );
}
