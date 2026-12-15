import { Card } from "../../bodies/ui/Card.jsx";
import { dmy } from "../../logic.js";
import { StatusTag } from "../StatusTag.jsx";
import { EcBody } from "./EcBody.jsx";

export function EcCard({ p, f, c }) {
  const ec = f.ec;
  return (
    <Card
      ic="coin"
      title="Encumbrance certificate analysis"
      sub={ec ? `Survey ${ec.survey} · ${dmy(ec.from)} to ${dmy(ec.to)}` : "Registration Department"}
      badge={<StatusTag c={c} />}
    >
      <EcBody p={p} ec={ec} L={f.loans} />
    </Card>
  );
}
