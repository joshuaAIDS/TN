export const CLEAR = "clear",
  ADVERSE = "adverse",
  CONFIRM = "confirm",
  NOT_CHECKED = "not_checked";

// critical: the land may not be saleable or may be lost (level at least HIGH); moderate: resolve before paying;
// minor: worth knowing.
export const CRITICAL = "critical",
  MODERATE = "moderate",
  MINOR = "minor";

export const SEVERITIES = [CRITICAL, MODERATE, MINOR];

/** CSS modifier of a status (tags, flags, chips): green, red, amber, grey. */
export const STATUS_CLASS = { [CLEAR]: "ok", [ADVERSE]: "bad", [CONFIRM]: "warn", [NOT_CHECKED]: "grey" };

export const STATUS_TEXT = { [CLEAR]: "Clear", [ADVERSE]: "Issue found", [CONFIRM]: "Confirm", [NOT_CHECKED]: "Not checked" };
