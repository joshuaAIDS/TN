import { TRANSFER } from "./TRANSFER.js";
import { namesMatch } from "./namesMatch.js";

export function ownership(f) {
  const pattaOwner = f.patta?.fields?.["Owner(s)"] || "";
  const entries = f.loans?.entries || [];
  const transfers = entries.filter(
    (e) => e.kind !== "loan" && e.kind !== "loan closed" && TRANSFER.test(e.nature || ""),
  );
  const named = transfers.filter((e) => e.claimant || e.executant);
  const last = named[named.length - 1] || null;
  return {
    pattaOwner,
    transfers,
    named,
    last,
    ecNames: named.length > 0,
    match: pattaOwner && last?.claimant ? namesMatch(pattaOwner, last.claimant) : null,
  };
}
