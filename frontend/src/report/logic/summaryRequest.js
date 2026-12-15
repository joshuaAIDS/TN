import { factsForAI } from "./factsForAI.js";

/** Body of POST /api/docs/report/summary. It carries no owner names. */
export const summaryRequest = (p, f, sc) => ({ facts: factsForAI(p, f, sc) });
