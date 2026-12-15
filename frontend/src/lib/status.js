// Status of a check, a tile or a result box. The values are the CSS classes that pick the shared
// --st-* colour tokens (green clear, red adverse, amber confirm, grey not checked).
export const TONE = Object.freeze({ clear: "good", adverse: "bad", confirm: "warn", none: "na" });

/** the words shown next to the colour, so colour is never the only signal */
export const TONE_LABEL = Object.freeze({
  [TONE.clear]: "Clear",
  [TONE.adverse]: "Adverse",
  [TONE.confirm]: "Confirm",
  [TONE.none]: "Not checked",
});
