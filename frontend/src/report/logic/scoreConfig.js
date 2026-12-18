// The score's cut-offs and the written rules printed in "How this score is calculated". The points are computed in
// score.js and the hard stops are the `floor` of a check (checkDefs.js); keep this text in step with both.
export const THRESHOLDS = { high: 50, medium: 25 };

export const LEVEL_RANK = { LOW: 0, MEDIUM: 1, HIGH: 2 };

export const SCORE_RULES = [
  { name: "Encumbrance (max 30)", text: "0 if the EC shows no open loan. 3 for a nil EC or receipts that match no loan. 20 for one open loan, +5 for each further open loan (cap 30). 10 if the EC was fetched but loans were not checked. 15 if no EC." },
  { name: "Road widening / HT line (max 30)", text: "0 if clear. 30 if notified for acquisition. In a national-highway corridor: 12 + 16% of the share inside the corridor (cap 28). 10 if not checked. An HT line over the plot is at least 25; inside an HT corridor at least 18." },
  { name: "Title / Patta (max 20)", text: "0 if the patta is read and the owner matches the EC. 10 if no patta. 15 if the owner differs from the EC. 20 for an A-Register restricted flag, a Waqf or HR&CE temple listing, or a map overlap of 10% or more with a water body or burial ground. 8 for smaller overlaps, nearby water, or a possible Waqf or HR&CE match." },
  { name: "Boundary / FMB (max 10)", text: "0 if the FMB sketch was fetched, 5 if not." },
  { name: "EC coverage (max 10)", text: "0 for 30+ years searched, 3 for 13 to 29 years, 6 for under 13 years, 10 if no EC." },
  { name: "Level", text: `Total ${THRESHOLDS.high}+ is HIGH, ${THRESHOLDS.medium} to ${THRESHOLDS.high - 1} is MEDIUM, below ${THRESHOLDS.medium} is LOW. Points for checks that were not done count as risk, so a missing check never looks clean.` },
  { name: "Hard-stop rules", text: "The level can never be lower than: HIGH for a plot notified for acquisition, listed as Waqf or HR&CE temple land, or classified as restricted land in the A-Register or the patta land type, or named in a pending court case (likely the same person); MEDIUM for a pending case naming a party of the same name, an open loan, an owner who differs from the EC, a map overlap of 10% or more with a water body or burial ground (unless the A-Register shows private land), an HT line over the plot, or mapped railway or defence land on the plot. A hard stop raises the level; it does not change the points." },
];
