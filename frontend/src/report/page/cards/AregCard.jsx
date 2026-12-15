import { Card } from "../../bodies/ui/Card.jsx";
import { AregBody } from "../../bodies/AregBody.jsx";
import { LandChips } from "../LandChips.jsx";
import { StatusTag } from "../StatusTag.jsx";

// Land classification: the Section 22-A restricted-land chips, then the A-Register reading.
export function AregCard({ f, C }) {
  return (
    <Card
      ic="doc"
      title="Land classification"
      sub="A-Register and patta land type: private, government, temple, Waqf or water body"
      badge={<StatusTag c={C.classification} />}
    >
      <LandChips C={C} />
      <AregBody f={f} />
    </Card>
  );
}
