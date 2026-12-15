import { Card } from "../../bodies/ui/Card.jsx";
import { OwnershipBody } from "../../bodies/OwnershipBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function OwnershipCard({ f, c }) {
  return (
    <Card ic="doc" title="Ownership check" sub="Patta owner and the EC title chain" badge={<StatusTag c={c} />}>
      <OwnershipBody f={f} />
    </Card>
  );
}
