// Pure budget helpers for the landing-page playground. These mirror the
// thresholds and alert levels used by server/services/alertService.js.

export const WARNING_THRESHOLD = 80;
export const CRITICAL_THRESHOLD = 100;

/**
 * Rounds money/percentages to 2 decimal places and removes float noise
 * (0.1 + 0.2 -> 0.3), matching server/utils/budgetStatus.js.
 */
export const roundToTwoDecimals = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round((number + Number.EPSILON) * 100) / 100;
};

/**
 * Percentage of the budget spent, rounded to 2 decimals.
 * Returns 0 when the limit is missing or not positive.
 */
export const calcPercent = (spent, limit) => {
  const limitNumber = Number(limit);
  if (!Number.isFinite(limitNumber) || limitNumber <= 0) return 0;

  const spentNumber = Number(spent);
  if (!Number.isFinite(spentNumber) || spentNumber <= 0) return 0;

  return roundToTwoDecimals((spentNumber / limitNumber) * 100);
};

/**
 * Maps a percentage to a budget status:
 *   green  -> under 80%
 *   yellow -> 80% up to (but not including) 100%
 *   red    -> 100% or more
 */
export const getStatus = (percent) => {
  const value = Number(percent);
  if (!Number.isFinite(value) || value < WARNING_THRESHOLD) return "green";
  if (value >= CRITICAL_THRESHOLD) return "red";
  return "yellow";
};

const formatPercent = (percent) => {
  const rounded = roundToTwoDecimals(percent);
  return `${rounded}%`;
};

const makeAlert = (level, percent) => {
  const label = level === "critical" ? "Critical" : "Warning";
  return {
    level,
    percent,
    message: `${label}: ${formatPercent(percent)} of budget used`,
  };
};

/**
 * Returns only the NEW alerts required for this spending level.
 *
 * - Under 80%: no alerts.
 * - 80% to <100%: warning, unless a warning already exists.
 * - 100% or more: critical; if the total jumped past both thresholds and no
 *   warning exists yet, a warning is emitted first too.
 * Existing levels in prevAlerts are never duplicated.
 */
export const evaluateAlerts = (prevAlerts, spent, limit) => {
  const percent = calcPercent(spent, limit);
  if (percent < WARNING_THRESHOLD) return [];

  const existingLevels = new Set(
    (Array.isArray(prevAlerts) ? prevAlerts : [])
      .map((alert) => (typeof alert === "string" ? alert : alert?.level))
      .filter(Boolean)
  );

  const newAlerts = [];

  if (percent >= CRITICAL_THRESHOLD) {
    if (!existingLevels.has("warning")) {
      newAlerts.push(makeAlert("warning", percent));
    }
    if (!existingLevels.has("critical")) {
      newAlerts.push(makeAlert("critical", percent));
    }
    return newAlerts;
  }

  if (!existingLevels.has("warning")) {
    newAlerts.push(makeAlert("warning", percent));
  }

  return newAlerts;
};

/**
 * Totals entry amounts grouped by a key (the service by default).
 * Returns an object like { EC2: 300, S3: 200 }.
 */
export const groupBy = (entries, key = "service") => {
  const totals = {};

  if (!Array.isArray(entries)) return totals;

  for (const entry of entries) {
    if (!entry) continue;

    const name = entry[key];
    if (name === undefined || name === null || name === "") continue;

    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    totals[name] = roundToTwoDecimals((totals[name] || 0) + amount);
  }

  return totals;
};
