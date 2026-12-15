import { nameKey } from "./nameKey.js";

export function namesMatch(a, b) {
  const A = new Set(
      nameKey(a)
        .split(" ")
        .filter((w) => w.length > 2),
    ),
    B = nameKey(b)
      .split(" ")
      .filter((w) => w.length > 2);
  return B.some((w) => A.has(w));
}
