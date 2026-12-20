// Thresholds shared by the budget status endpoint and the alert engine,
// so "yellow" and "warning" always mean the same thing.
const WARNING_THRESHOLD = 80; // percent
const CRITICAL_THRESHOLD = 100; // percent

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Rounds to 2 decimal places (money / percentages).
 * The tiny EPSILON nudge avoids classic float issues like 1.005 * 100 = 100.4999...
 */
const roundToTwoDecimals = (value) => {
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

/**
 * Percentage of the budget that has been spent, rounded to 2 decimals.
 * Both the status endpoint and the alert engine use this exact number, so a
 * budget can never show "yellow" on the dashboard without an alert (or vice versa).
 */
const calculatePercentUsed = (spent, monthlyLimit) => {
  if (!monthlyLimit || monthlyLimit <= 0) {
    return 0;
  }
  return roundToTwoDecimals((spent / monthlyLimit) * 100);
};

/**
 * Maps percentUsed to the dashboard colour:
 *   green  -> under 80%
 *   yellow -> 80% up to (but not including) 100%
 *   red    -> 100% or more
 */
const getBudgetStatus = (percentUsed) => {
  if (percentUsed >= CRITICAL_THRESHOLD) {
    return "red";
  }
  if (percentUsed >= WARNING_THRESHOLD) {
    return "yellow";
  }
  return "green";
};

/**
 * formatMonth(1, 2026) -> "January 2026"
 */
const formatMonth = (month, year) => {
  return `${MONTH_NAMES[month - 1]} ${year}`;
};

/**
 * formatShortMonth(1, 2026) -> "Jan 2026" (used for chart labels)
 */
const formatShortMonth = (month, year) => {
  return `${MONTH_NAMES[month - 1].slice(0, 3)} ${year}`;
};

module.exports = {
  WARNING_THRESHOLD,
  CRITICAL_THRESHOLD,
  roundToTwoDecimals,
  calculatePercentUsed,
  getBudgetStatus,
  formatMonth,
  formatShortMonth,
};
