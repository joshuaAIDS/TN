import { Card } from "../../bodies/ui/Card.jsx";
import { HrceBody } from "../../bodies/HrceBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function HrceCard({ f, c }) {
  return (
    <Card ic="doc" title="HR&CE temple lands" sub="Tamil Nadu HR&CE temple lands register" badge={<StatusTag c={c} />}>
      <HrceBody f={f} />
    </Card>
  );
}
