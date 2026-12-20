// Small presentation helpers shared by the Spendly pages.

export const MONTH_NAMES = [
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
 * formatCurrency(1250.5) -> "$1,250.50"
 * Falls back to "XYZ 12.50" if the currency code is not a valid ISO code,
 * so one odd entry can never crash a table render.
 */
export const formatCurrency = (value, currency = "USD") => {
  const amount = Number(value) || 0;

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

/**
 * formatCompactCurrency(12500) -> "$12.5K"
 * Used for chart axis labels where full amounts would be too wide.
 */
export const formatCompactCurrency = (value) => {
  const amount = Number(value) || 0;

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);
};

/**
 * formatDate("2026-01-31T00:00:00.000Z") -> "Jan 31, 2026"
 * Uses UTC on purpose: cost dates are stored as UTC midnight for the chosen
 * calendar day, and showing them in local time could display the day before.
 */
export const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
};

/**
 * formatDateTime("2026-01-31T14:05:00.000Z") -> "Jan 31, 2026, 2:05 PM" (local time)
 * Used for real timestamps such as when an alert was created.
 */
export const formatDateTime = (value) => {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

/**
 * Converts a date value to the "YYYY-MM-DD" string an <input type="date">
 * expects. Uses the UTC date so the form shows the same calendar day that
 * was saved.
 */
export const toDateInputValue = (value) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toISOString().slice(0, 10);
};

/**
 * formatMonthYear(1, 2026) -> "January 2026"
 */
export const formatMonthYear = (month, year) => {
  return `${MONTH_NAMES[month - 1] || month} ${year}`;
};
