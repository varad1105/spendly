const CostEntry = require("../models/CostEntry");
const Alert = require("../models/Alert");
const {
  roundToTwoDecimals,
  formatShortMonth,
} = require("../utils/budgetStatus");
const { getBudgetsStatus } = require("./budgetService");

/**
 * Sums CostEntry.amount for dates in [start, end).
 * Returns 0 when no entries match (empty collection, empty range, etc.).
 */
const sumCostsInRange = async (start, end) => {
  const [result] = await CostEntry.aggregate([
    { $match: { date: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: null,
        total: { $sum: { $ifNull: ["$amountUsd", "$amount"] } },
      },
    },
  ]);

  // When nothing matches, $group produces no document at all -> result is undefined.
  return result ? roundToTwoDecimals(result.total) : 0;
};

/**
 * Translates the optional from/to query params into a MongoDB date filter.
 *   from -> $gte from (inclusive)
 *   to   -> $lt the start of the NEXT day, so the whole "to" day is included
 *           (the same rule used by GET /api/costs)
 * Returns an empty object when neither bound was given (= all time).
 */
const buildDateFilter = (from, to) => {
  const dateFilter = {};

  if (from) {
    dateFilter.$gte = new Date(from);
  }

  if (to) {
    const startOfNextDay = new Date(to);
    startOfNextDay.setUTCHours(0, 0, 0, 0);
    startOfNextDay.setUTCDate(startOfNextDay.getUTCDate() + 1);
    dateFilter.$lt = startOfNextDay;
  }

  return dateFilter;
};

/**
 * GET /api/dashboard/summary
 *
 * Returns:
 *   thisMonth     - total spend in the current UTC month
 *   lastMonth     - total spend in the previous UTC month
 *   percentChange - change from last month to this month, in percent, rounded
 *                   to 2 decimals:
 *                     lastMonth = 0 and thisMonth = 0 -> 0   (nothing changed)
 *                     lastMonth = 0 and thisMonth > 0 -> null (cannot divide by 0;
 *                                                             UI shows "N/A"/"New")
 *                     otherwise -> (this - last) / last * 100
 *   unreadAlerts  - number of alerts where isRead is false
 */
const getSummary = async () => {
  const now = new Date();
  const year = now.getUTCFullYear();
  const monthIndex = now.getUTCMonth(); // 0-based: 0 = January

  // Date.UTC rolls negative/overflow month indexes into the right year,
  // so monthIndex - 1 in January correctly becomes December of last year.
  const startOfLastMonth = new Date(Date.UTC(year, monthIndex - 1, 1));
  const startOfThisMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startOfNextMonth = new Date(Date.UTC(year, monthIndex + 1, 1));

  // Three independent queries -> run them in parallel.
  const [thisMonth, lastMonth, unreadAlerts] = await Promise.all([
    sumCostsInRange(startOfThisMonth, startOfNextMonth),
    sumCostsInRange(startOfLastMonth, startOfThisMonth),
    Alert.countDocuments({ isRead: false }),
  ]);

  let percentChange;
  if (lastMonth === 0) {
    percentChange = thisMonth === 0 ? 0 : null;
  } else {
    percentChange = roundToTwoDecimals(((thisMonth - lastMonth) / lastMonth) * 100);
  }

  return { thisMonth, lastMonth, percentChange, unreadAlerts };
};

/**
 * GET /api/dashboard/by-service?from&to
 *
 * Aggregation pipeline:
 *   1. $match   - keep only costs inside the date range (or all costs)
 *   2. $group   - one bucket per service id, summing amount
 *   3. $lookup  - join the "services" collection to get that service's details
 *   4. $unwind  - turn the joined array (always 1 item) into an object
 *   5. $project - output { name, provider, total } with total rounded
 *   6. $sort    - biggest total first
 *
 * Shape: [{ name, provider, total }]
 */
const getSpendByService = async ({ from, to } = {}) => {
  // Build the $match stage. With no from/to we match every entry.
  const match = {};
  const dateFilter = buildDateFilter(from, to);
  if (Object.keys(dateFilter).length > 0) {
    match.date = dateFilter;
  }

  return CostEntry.aggregate([
    { $match: match },
    { $group: { _id: "$service", total: { $sum: { $ifNull: ["$amountUsd", "$amount"] } } } },
    {
      $lookup: {
        from: "services",
        localField: "_id",
        foreignField: "_id",
        as: "service",
      },
    },
    // Services in use cannot be deleted, so every cost has a matching service.
    { $unwind: "$service" },
    {
      $project: {
        _id: 0,
        name: "$service.name",
        provider: "$service.provider",
        total: { $round: ["$total", 2] },
      },
    },
    { $sort: { total: -1, name: 1 } },
  ]);
};

/**
 * GET /api/dashboard/by-team?from&to
 *
 * Same pipeline as by-service, but grouped by team and joined with "teams".
 * Shape: [{ name, total }]
 */
const getSpendByTeam = async ({ from, to } = {}) => {
  const match = {};
  const dateFilter = buildDateFilter(from, to);
  if (Object.keys(dateFilter).length > 0) {
    match.date = dateFilter;
  }

  return CostEntry.aggregate([
    { $match: match },
    { $group: { _id: "$team", total: { $sum: { $ifNull: ["$amountUsd", "$amount"] } } } },
    {
      $lookup: {
        from: "teams",
        localField: "_id",
        foreignField: "_id",
        as: "team",
      },
    },
    { $unwind: "$team" },
    {
      $project: {
        _id: 0,
        name: "$team.name",
        total: { $round: ["$total", 2] },
      },
    },
    { $sort: { total: -1, name: 1 } },
  ]);
};

/**
 * GET /api/dashboard/trend?months=6
 *
 * Returns one entry per month for the last N months (oldest first, ending
 * with the current month): [{ label: "Jan 2026", total }]
 *
 * Months without any costs are filled with total 0 in JavaScript, so the
 * array ALWAYS has exactly N entries (the database only returns months that
 * actually have costs).
 */
const getSpendTrend = async (months = 6) => {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonthIndex = now.getUTCMonth(); // 0-based

  // 1. Build the list of month buckets, oldest first.
  //    offset = months - 1 is the oldest month, offset = 0 is the current month.
  const buckets = [];
  for (let offset = months - 1; offset >= 0; offset--) {
    const start = new Date(Date.UTC(currentYear, currentMonthIndex - offset, 1));
    const end = new Date(Date.UTC(currentYear, currentMonthIndex - offset + 1, 1));

    buckets.push({
      year: start.getUTCFullYear(),
      month: start.getUTCMonth() + 1, // 1-12, to match our other month values
      label: formatShortMonth(start.getUTCMonth() + 1, start.getUTCFullYear()),
      start,
      end,
    });
  }

  // 2. One aggregation for the whole window: sum amounts per year + month.
  const firstStart = buckets[0].start;
  const lastEnd = buckets[buckets.length - 1].end;

  const rows = await CostEntry.aggregate([
    { $match: { date: { $gte: firstStart, $lt: lastEnd } } },
    {
      $group: {
        _id: { year: { $year: "$date" }, month: { $month: "$date" } },
        total: { $sum: { $ifNull: ["$amountUsd", "$amount"] } },
      },
    },
  ]);

  // 3. Index the database results by "year-month" for quick lookup.
  const totalsByMonth = new Map(
    rows.map((row) => [
      `${row._id.year}-${row._id.month}`,
      roundToTwoDecimals(row.total),
    ])
  );

  // 4. Walk our buckets and fill in the totals; missing months stay at 0.
  return buckets.map((bucket) => ({
    label: bucket.label,
    total: totalsByMonth.get(`${bucket.year}-${bucket.month}`) || 0,
  }));
};

/**
 * GET /api/dashboard/budget-status
 * Reuses the exact same logic as GET /api/budgets/status so both endpoints
 * can never disagree.
 */
const getBudgetStatus = async () => {
  return getBudgetsStatus();
};

module.exports = {
  getSummary,
  getSpendByService,
  getSpendByTeam,
  getSpendTrend,
  getBudgetStatus,
};
