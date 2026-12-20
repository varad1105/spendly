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
    {
      $group: {
        _id: null,
        total: { $sum: { $ifNull: ["$amountUsd", "$amount"] } },
      },
    },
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
 * Returns the alert levels required for a given budget usage percentage.
 * Reaching >=100% requires both a warning and a critical alert, so a budget
 * that jumps straight past both thresholds produces the same alerts as the
 * landing-page playground. Never returns duplicates.
 */
const getRequiredAlertLevels = (percentUsed) => {
  const levels = [];
  if (percentUsed >= WARNING_THRESHOLD) {
    levels.push("warning");
  }
  if (percentUsed >= CRITICAL_THRESHOLD) {
    levels.push("critical");
  }
  return levels;
};

/**
 * Reconciles the alerts for ONE budget with its current spending.
 *
 * - Creates any missing warning/critical alert required by the current spend.
 * - Updates existing alerts with the latest message (scope, limit, percent).
 * - Removes alerts that are no longer justified (spending dropped below a
 *   threshold) or that belong to an old month/team after a budget edit.
 * - Preserves `isRead` on alerts that are still required.
 *
 * Called whenever a cost entry changes OR a budget is created/updated, so
 * alerts can never get out of sync with the budget status.
 *
 * @returns {Promise<Array>} the alerts that were newly created
 */
const syncBudgetAlerts = async (budgetDoc) => {
  const budgetId = toId(budgetDoc);

  // Re-load with populated names when the caller passed a raw document.
  let budget = budgetDoc;
  const teamPopulated = budget.team && typeof budget.team === "object" && budget.team.name;
  const serviceId = toId(budget.service);
  const servicePopulated = !serviceId || (budget.service && budget.service.name);

  if (!teamPopulated || !servicePopulated) {
    budget = await Budget.findById(budgetId)
      .populate("team", "name")
      .populate("service", "name");

    if (!budget) {
      return [];
    }
  }

  const teamId = toId(budget.team);
  const spent = await getSpentForBudget(budget);
  const percentUsed = calculatePercentUsed(spent, budget.monthlyLimit);
  const levels = getRequiredAlertLevels(percentUsed);

  // Drop alerts that are no longer required, or that point at an old period
  // or team (after the budget's scope/month was edited).
  if (levels.length === 0) {
    await Alert.deleteMany({ budget: budget._id });
    return [];
  }

  await Alert.deleteMany({
    budget: budget._id,
    $or: [
      { level: { $nin: levels } },
      { month: { $ne: budget.month } },
      { year: { $ne: budget.year } },
      { team: { $ne: teamId } },
    ],
  });

  const newAlerts = [];

  for (const level of levels) {
    const message = buildAlertMessage(budget, level, percentUsed, spent);

    try {
      // Upsert keeps isRead on existing alerts while refreshing the message.
      const result = await Alert.updateOne(
        { budget: budget._id, level, month: budget.month, year: budget.year },
        {
          $set: {
            team: teamId,
            message,
          },
          $setOnInsert: {
            budget: budget._id,
            level,
            month: budget.month,
            year: budget.year,
            isRead: false,
          },
        },
        { upsert: true }
      );

      if (result.upsertedCount > 0) {
        newAlerts.push({
          budget: budget._id,
          level,
          month: budget.month,
          year: budget.year,
          message,
        });
      }
    } catch (error) {
      // Two requests at the same moment can both decide to upsert; the unique
      // index lets one insert and rejects the other with error code 11000.
      if (error.code !== 11000) {
        throw error;
      }
    }
  }

  return newAlerts;
};

/**
 * The heart of Spendly. Called after a cost entry is created, updated or
 * deleted. It finds every budget that applies to that entry's team, service
 * and month and reconciles its alerts with the new spending totals.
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

  for (const budget of budgets) {
    const created = await syncBudgetAlerts(budget);
    newAlerts.push(...created);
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
  getRequiredAlertLevels,
  syncBudgetAlerts,
  checkBudgetThresholds,
  getAlerts,
  markAlertAsRead,
};
