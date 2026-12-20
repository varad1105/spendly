const Budget = require("../models/Budget");
const Alert = require("../models/Alert");
const CostEntry = require("../models/CostEntry");
const AppError = require("../utils/AppError");
const {
  WARNING_THRESHOLD,
  CRITICAL_THRESHOLD,
  roundToTwoDecimals,
  calculatePercentUsed,
  formatMonth,
} = require("../utils/budgetStatus");

// Related documents attached to alerts in responses.
const ALERT_POPULATE = [
  { path: "team", select: "name" },
  {
    path: "budget",
    select: "monthlyLimit service month year",
    populate: { path: "service", select: "name provider" },
  },
];

/**
 * Accepts either a raw ObjectId or a populated document and returns the id.
 * This lets getSpentForBudget work whether or not budget.team / budget.service
 * were populated.
 */
const toId = (value) => {
  return value && value._id ? value._id : value;
};

/**
 * Returns the UTC date boundaries of a month:
 *   start = first millisecond of the month   (inclusive, $gte)
 *   end   = first millisecond of next month  (exclusive, $lt)
 *
 * JS months are 0-indexed, so month 1 (January) is index 0 and
 * Date.UTC(year, 12, 1) automatically rolls over to January of year + 1.
 */
const getMonthDateRange = (month, year) => {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  return { start, end };
};

/**
 * Sums CostEntry.amount for everything that counts towards a budget:
 *   - the budget's team
 *   - the budget's service (only if it is a service budget; null = all services)
 *   - dates inside the budget's month/year (UTC)
 *
 * Uses a MongoDB aggregation pipeline instead of loading every entry into
 * Node, so the database does the summing.
 */
const getSpentForBudget = async (budget) => {
  const { start, end } = getMonthDateRange(budget.month, budget.year);

  const match = {
    team: toId(budget.team),
    date: { $gte: start, $lt: end },
  };

  // A null/absent service means the budget covers every service of the team.
  const budgetServiceId = toId(budget.service);
  if (budgetServiceId) {
    match.service = budgetServiceId;
  }

  const [result] = await CostEntry.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);

  // No matching entries -> no result document -> spent is 0.
  // Round to 2 decimals to remove floating-point noise (0.1 + 0.2 = 0.30000000000000004).
  return result ? roundToTwoDecimals(result.total) : 0;
};

/**
 * Builds a human-readable alert message, e.g.
 *   "Warning: Platform (all services) has used 85% of its January 2026 budget (850 of 1000)."
 *   "Critical: Platform - EC2 has used 120% of its January 2026 budget (1200 of 1000). Budget exceeded."
 */
const buildAlertMessage = (budget, level, percentUsed, spent) => {
  const teamName = budget.team && budget.team.name ? budget.team.name : "Team";
  const serviceName = budget.service && budget.service.name ? budget.service.name : null;

  // Team-wide budget -> "Platform (all services)"; service budget -> "Platform - EC2".
  const scope = serviceName ? `${teamName} - ${serviceName}` : `${teamName} (all services)`;

  const prefix = level === "critical" ? "Critical" : "Warning";
  const suffix = level === "critical" ? " Budget exceeded." : "";

  return `${prefix}: ${scope} has used ${percentUsed}% of its ${formatMonth(
    budget.month,
    budget.year
  )} budget (${spent} of ${budget.monthlyLimit}).${suffix}`;
};

/**
 * The heart of Spendly. Called after a cost entry is created, updated or
 * deleted. It checks every budget that applies to that entry's team, service
 * and month, and creates a warning (>= 80%) or critical (>= 100%) alert when
 * a threshold is reached.
 *
 * Alerts are never duplicated: the upsert below only inserts when no alert
 * with the same (budget, level, month, year) exists, and the unique index on
 * Alert is the final guarantee at the database level.
 *
 * @param {{ team, service, date }} costEntry - a CostEntry document (or any
 *        object with those three fields)
 * @returns {Promise<Array>} the alerts that were newly created
 */
const checkBudgetThresholds = async (costEntry) => {
  const teamId = toId(costEntry.team);
  const serviceId = toId(costEntry.service);
  const date = new Date(costEntry.date);

  // Budgets are monthly, so we need the month/year of the cost entry (UTC).
  const month = date.getUTCMonth() + 1;
  const year = date.getUTCFullYear();

  // Which budgets apply to this entry?
  //   1. the team-wide budget for this team/month/year (service: null)
  //   2. the budget for this specific service in this team/month/year
  // Budgets for the team's OTHER services do not apply.
  const budgets = await Budget.find({
    team: teamId,
    month,
    year,
    $or: [{ service: serviceId }, { service: null }],
  })
    .populate("team", "name")
    .populate("service", "name");

  const newAlerts = [];

  // Budgets are few per team/month, so checking them one by one keeps the
  // logic easy to follow.
  for (const budget of budgets) {
    const spent = await getSpentForBudget(budget);
    const percentUsed = calculatePercentUsed(spent, budget.monthlyLimit);

    // Decide which alert level this spending requires.
    // Critical wins if both thresholds have been crossed.
    let level = null;
    if (percentUsed >= CRITICAL_THRESHOLD) {
      level = "critical";
    } else if (percentUsed >= WARNING_THRESHOLD) {
      level = "warning";
    }

    // Under 80%: nothing to alert.
    if (!level) {
      continue;
    }

    const message = buildAlertMessage(budget, level, percentUsed, spent);

    try {
      // Upsert = "update the matching alert, or insert it if it does not exist".
      // $setOnInsert only applies when a NEW alert is inserted, so an existing
      // alert keeps its original message and its isRead flag.
      const result = await Alert.updateOne(
        { budget: budget._id, level, month, year },
        {
          $setOnInsert: {
            budget: budget._id,
            team: teamId,
            level,
            message,
            month,
            year,
            isRead: false,
          },
        },
        { upsert: true }
      );

      // upsertedCount is 1 only when a new alert was actually inserted.
      if (result.upsertedCount > 0) {
        newAlerts.push({
          budget: budget._id,
          level,
          month,
          year,
          message,
        });
      }
    } catch (error) {
      // Two requests at the same moment can both decide to upsert; the unique
      // index lets one insert and rejects the other with error code 11000.
      // That is exactly what we want (one alert), so we safely ignore it.
      if (error.code !== 11000) {
        throw error;
      }
    }
  }

  return newAlerts;
};

/**
 * Lists alerts, newest first. Pass { unread: true } to hide read alerts.
 */
const getAlerts = async ({ unread = false } = {}) => {
  const query = {};
  if (unread) {
    query.isRead = false;
  }

  return Alert.find(query)
    .populate(ALERT_POPULATE)
    .sort({ createdAt: -1, _id: -1 });
};

/**
 * Marks one alert as read. Marking an already-read alert is harmless
 * (it simply returns the alert unchanged).
 */
const markAlertAsRead = async (id) => {
  const alert = await Alert.findById(id);

  if (!alert) {
    throw new AppError("Alert not found", 404);
  }

  if (!alert.isRead) {
    alert.isRead = true;
    await alert.save();
  }

  await alert.populate(ALERT_POPULATE);

  return alert;
};

module.exports = {
  getSpentForBudget,
  checkBudgetThresholds,
  getAlerts,
  markAlertAsRead,
};
