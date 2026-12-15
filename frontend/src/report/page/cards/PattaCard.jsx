import { Card } from "../../bodies/ui/Card.jsx";
import { StatusTag } from "../StatusTag.jsx";
import { PattaBody } from "./PattaBody.jsx";

export function PattaCard({ p, f, c }) {
  const ap = p?.state === "AP";
  return (
    <Card
      ic="doc"
      title={ap ? "1-B / Adangal (ROR)" : "Patta and chitta"}
      sub={ap ? "Revenue Department (Meebhoomi): owner, extent and land type" : "Revenue Department: owner, extent and land type"}
      badge={<StatusTag c={c} />}
    >
      <PattaBody p={p} f={f} />
    </Card>
  );
}
