import { Card } from "../../bodies/ui/Card.jsx";
import { WaqfBody } from "../../bodies/WaqfBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function WaqfCard({ f, c }) {
  return (
    <Card ic="doc" title="Waqf Board lands" sub="Tamil Nadu Waqf Board lands list" badge={<StatusTag c={c} />}>
      <WaqfBody f={f} />
    </Card>
  );
}
