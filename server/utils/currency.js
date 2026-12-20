// Spendly keeps budgets and dashboard totals in a single base currency (USD).
// Cost entries can be recorded in any supported currency; the USD equivalent
// is stored on the entry as `amountUsd` so every aggregation sums the same unit.
//
// These are fixed reference rates for this demo app (1 unit of currency in USD).
// In a production system they would come from a rates provider and be refreshed.

const RATES_TO_USD = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  CAD: 0.74,
  AUD: 0.66,
  INR: 0.012,
  JPY: 0.0067,
  SGD: 0.74,
};

const SUPPORTED_CURRENCIES = Object.keys(RATES_TO_USD);

const roundToTwoDecimals = (value) => {
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

/**
 * Converts an amount in a supported currency to USD, rounded to 2 decimals.
 */
const convertToUsd = (amount, currency = "USD") => {
  const code = String(currency || "USD").toUpperCase();
  const rate = RATES_TO_USD[code];

  if (!rate) {
    return null;
  }

  const value = Number(amount);
  if (!Number.isFinite(value)) {
    return null;
  }

  return roundToTwoDecimals(value * rate);
};

module.exports = {
  RATES_TO_USD,
  SUPPORTED_CURRENCIES,
  convertToUsd,
};
