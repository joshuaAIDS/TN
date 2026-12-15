import { Card } from "../../bodies/ui/Card.jsx";
import { TasmacBody } from "../../bodies/TasmacBody.jsx";
import { StatusTag } from "../StatusTag.jsx";

export function TasmacCard({ p, c }) {
  return (
    <Card ic="plot" title="TASMAC shops" sub="Distance to the nearest TASMAC retail shops" badge={<StatusTag c={c} />}>
      <TasmacBody p={p} />
    </Card>
  );
}
