const Budget = require("../models/Budget");
const Team = require("../models/Team");
const Service = require("../models/Service");
const Alert = require("../models/Alert");
const AppError = require("../utils/AppError");
const { getSpentForBudget, syncBudgetAlerts } = require("./alertService");
const {
  roundToTwoDecimals,
  calculatePercentUsed,
  getBudgetStatus,
  formatMonth,
} = require("../utils/budgetStatus");

const POPULATE = [
  { path: "team", select: "name" },
  { path: "service", select: "name provider category" },
];

/**
 * Friendly, specific 409 message for a duplicate budget.
 */
const duplicateMessage = (month, year, serviceId) => {
  return serviceId
    ? `A budget for this service already exists for ${formatMonth(month, year)}`
    : `A team-wide budget for this team already exists for ${formatMonth(month, year)}`;
};

/**
 * Confirms the referenced team exists, and the service too when one is given.
 * Throws 404 otherwise so budgets can never point at missing documents.
 */
const ensureTeamAndServiceExist = async (teamId, serviceId) => {
  const [teamExists, serviceExists] = await Promise.all([
    Team.exists({ _id: teamId }),
    serviceId ? Service.exists({ _id: serviceId }) : true,
  ]);

  if (!teamExists) {
    throw new AppError("Team not found", 404);
  }
  if (!serviceExists) {
    throw new AppError("Service not found", 404);
  }
};

/**
 * Returns all budgets with team and service names attached.
 */
const getBudgets = async () => {
  return Budget.find()
    .populate(POPULATE)
    .sort({ year: -1, month: -1, createdAt: -1 });
};

/**
 * Returns one budget by id, or throws 404.
 */
const getBudgetById = async (id) => {
  const budget = await Budget.findById(id).populate(POPULATE);

  if (!budget) {
    throw new AppError("Budget not found", 404);
  }

  return budget;
};

/**
 * Creates a budget. A duplicate (same team, service, month and year) is
 * rejected with a friendly 409 before it ever reaches the unique index.
 */
const createBudget = async (data) => {
  // A missing service means a team-wide budget; always store null, never undefined.
  const serviceId = data.service ?? null;

  await ensureTeamAndServiceExist(data.team, serviceId);

  const duplicate = await Budget.findOne({
    team: data.team,
    service: serviceId,
    month: data.month,
    year: data.year,
  });

  if (duplicate) {
    throw new AppError(duplicateMessage(data.month, data.year, serviceId), 409);
  }

  const budget = await Budget.create({
    team: data.team,
    service: serviceId,
    monthlyLimit: data.monthlyLimit,
    month: data.month,
    year: data.year,
  });

  await budget.populate(POPULATE);

  // Spend may already be above 80% / 100% when the budget is created, so
  // reconcile alerts immediately rather than waiting for the next cost entry.
  await syncBudgetAlerts(budget);

  return budget;
};

/**
 * Updates a budget's limit, period, team or service.
 * If any field of the unique key (team, service, month, year) changes, the
 * new combination is checked for duplicates.
 */
const updateBudget = async (id, data) => {
  const budget = await Budget.findById(id);

  if (!budget) {
    throw new AppError("Budget not found", 404);
  }

  // Work out what the unique key will be AFTER the update.
  const nextTeam = data.team !== undefined ? data.team : budget.team;
  const nextService = data.service !== undefined ? data.service : budget.service;
  const nextMonth = data.month !== undefined ? data.month : budget.month;
  const nextYear = data.year !== undefined ? data.year : budget.year;

  // Referenced documents must exist whenever they are being set/changed.
  if (data.team !== undefined || data.service) {
    await ensureTeamAndServiceExist(nextTeam, nextService);
  }

  // Did any part of the unique key actually change?
  const keyChanged =
    nextTeam.toString() !== budget.team.toString() ||
    String(nextService ?? null) !== String(budget.service ?? null) ||
    nextMonth !== budget.month ||
    nextYear !== budget.year;

  if (keyChanged) {
    // _id: { $ne: budget._id } excludes the budget being updated itself.
    const duplicate = await Budget.findOne({
      team: nextTeam,
      service: nextService ?? null,
      month: nextMonth,
      year: nextYear,
      _id: { $ne: budget._id },
    });

    if (duplicate) {
      throw new AppError(
        duplicateMessage(nextMonth, nextYear, nextService ?? null),
        409
      );
    }
  }

  budget.team = nextTeam;
  budget.service = nextService ?? null;
  budget.month = nextMonth;
  budget.year = nextYear;

  if (data.monthlyLimit !== undefined) {
    budget.monthlyLimit = data.monthlyLimit;
  }

  await budget.save();
  await budget.populate(POPULATE);

  // Editing the limit or scope can create alerts, change their messages, or
  // make existing alerts obsolete; reconcile them with the updated budget.
  await syncBudgetAlerts(budget);

  return budget;
};

/**
 * Deletes a budget together with its alerts (alerts without a budget are
 * meaningless and would otherwise be left as orphans).
 */
const deleteBudget = async (id) => {
  const budget = await Budget.findById(id).populate(POPULATE);

  if (!budget) {
    throw new AppError("Budget not found", 404);
  }

  await Alert.deleteMany({ budget: budget._id });
  await budget.deleteOne();

  return budget;
};

/**
 * GET /api/budgets/status
 * For every budget, returns the same fields as GET /api/budgets plus:
 *   spent       - total cost logged this month for the budget's scope
 *   remaining   - monthlyLimit - spent (negative when over budget)
 *   percentUsed - spent / monthlyLimit * 100, rounded to 2 decimals
 *   status      - "green" (< 80), "yellow" (80-99.99), "red" (>= 100)
 */
const getBudgetsStatus = async () => {
  const budgets = await Budget.find()
    .populate(POPULATE)
    .sort({ year: -1, month: -1, createdAt: -1 });

  // Each budget needs its own aggregation, so run them in parallel.
  return Promise.all(
    budgets.map(async (budget) => {
      const spent = await getSpentForBudget(budget);
      const percentUsed = calculatePercentUsed(spent, budget.monthlyLimit);

      return {
        ...budget.toObject(),
        spent,
        remaining: roundToTwoDecimals(budget.monthlyLimit - spent),
        percentUsed,
        status: getBudgetStatus(percentUsed),
      };
    })
  );
};

module.exports = {
  getBudgets,
  getBudgetById,
  createBudget,
  updateBudget,
  deleteBudget,
  getBudgetsStatus,
};
