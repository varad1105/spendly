const CostEntry = require("../models/CostEntry");
const Team = require("../models/Team");
const Service = require("../models/Service");
const AppError = require("../utils/AppError");
const alertService = require("./alertService");

// Related documents we attach to every cost entry in responses.
const POPULATE = [
  { path: "team", select: "name" },
  { path: "service", select: "name provider category" },
  { path: "createdBy", select: "name email role" },
];

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

// Only these fields may be used for sorting. This is a whitelist so a client
// cannot inject arbitrary fields or operators through the sort query param.
const SORTABLE_FIELDS = ["date", "amount", "createdAt", "updatedAt"];

/**
 * Translates the validated query-string filters into a MongoDB filter object.
 *
 * Supported filters:
 *   team     -> costs for that team id
 *   service  -> costs for that service id
 *   provider -> costs whose service belongs to that provider (e.g. "AWS")
 *   from     -> costs on or after this date
 *   to       -> costs on or before the END of this day (inclusive)
 */
const buildCostQuery = async (filters = {}) => {
  const query = {};

  if (filters.team) {
    query.team = filters.team;
  }

  if (filters.service) {
    query.service = filters.service;
  }

  // CostEntry does not store the provider itself; it lives on the referenced
  // Service. So we first find the service ids for that provider and then
  // match cost entries whose `service` is one of those ids.
  if (filters.provider) {
    const providerServiceIds = await Service.distinct("_id", {
      provider: filters.provider,
    });

    if (query.service) {
      // Both service and provider were given: the service only matches if it
      // belongs to the requested provider. Otherwise force an empty result.
      const serviceMatchesProvider = providerServiceIds.some(
        (id) => id.toString() === query.service.toString()
      );
      query.service = { $in: serviceMatchesProvider ? [query.service] : [] };
    } else {
      query.service = { $in: providerServiceIds };
    }
  }

  // Date range filter
  if (filters.from || filters.to) {
    query.date = {};

    if (filters.from) {
      // "From" is inclusive: >= the start of the given day (or exact time).
      query.date.$gte = new Date(filters.from);
    }

    if (filters.to) {
      // "To" must include the whole end day. A date like 2026-01-31 parses to
      // 2026-01-31T00:00:00.000Z (the START of that day), so using $lte with
      // it would exclude almost the entire day. Instead we take the start of
      // that day, add one day, and use $lt (strictly before the next day).
      //   to = 2026-01-31  ->  date < 2026-02-01T00:00:00.000Z
      // which includes every entry on Jan 31 up to 23:59:59.999 UTC.
      const startOfDay = new Date(filters.to);
      startOfDay.setUTCHours(0, 0, 0, 0);

      const startOfNextDay = new Date(startOfDay);
      startOfNextDay.setUTCDate(startOfNextDay.getUTCDate() + 1);

      query.date.$lt = startOfNextDay;
    }
  }

  return query;
};

/**
 * Turns "sort=-date" into a Mongoose sort object { date: -1, _id: -1 }.
 * The extra _id sort keeps page boundaries stable when two entries share
 * the same date (or amount).
 */
const parseSort = (sort) => {
  const sortOption = sort || `-date`;

  const direction = sortOption.startsWith("-") ? -1 : 1;
  const field = sortOption.replace(/^[-+]/, "");

  if (!SORTABLE_FIELDS.includes(field)) {
    throw new AppError(`Invalid sort field: ${field}`, 400);
  }

  return { [field]: direction, _id: -1 };
};

/**
 * Returns one page of cost entries matching the filters.
 *
 * @param {Object} filters  { team, service, provider, from, to }
 * @param {Object} options  { page, limit, sort }
 * @returns {Promise<{ data, total, page, pages }>}
 */
const listCosts = async (filters = {}, options = {}) => {
  // Clamp paging values even though Joi already validated them, so the
  // function stays safe if called directly from another service or a test.
  const page = Math.max(1, parseInt(options.page, 10) || 1);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, parseInt(options.limit, 10) || DEFAULT_LIMIT)
  );
  const sort = parseSort(options.sort);

  const query = await buildCostQuery(filters);
  const skip = (page - 1) * limit;

  // Run the page query and the total count in parallel.
  const [data, total] = await Promise.all([
    CostEntry.find(query)
      .populate(POPULATE)
      .sort(sort)
      .skip(skip)
      .limit(limit),
    CostEntry.countDocuments(query),
  ]);

  const pages = Math.ceil(total / limit);

  return { data, total, page, pages };
};

/**
 * Returns one cost entry by id, or throws 404 if it does not exist.
 */
const getCostById = async (id) => {
  const entry = await CostEntry.findById(id).populate(POPULATE);

  if (!entry) {
    throw new AppError("Cost entry not found", 404);
  }

  return entry;
};

/**
 * Creates a cost entry for the logged-in user after confirming that the
 * referenced team and service exist.
 */
const createCost = async (data, userId) => {
  const [teamExists, serviceExists] = await Promise.all([
    Team.exists({ _id: data.team }),
    Service.exists({ _id: data.service }),
  ]);

  if (!teamExists) {
    throw new AppError("Team not found", 404);
  }
  if (!serviceExists) {
    throw new AppError("Service not found", 404);
  }

  const entry = await CostEntry.create({
    team: data.team,
    service: data.service,
    amount: data.amount,
    currency: data.currency,
    date: data.date,
    notes: data.notes,
    createdBy: userId,
  });

  // This new spending may push one or more budgets past 80% or 100%.
  await alertService.checkBudgetThresholds(entry);

  // Re-read with populated fields so the response matches GET responses.
  return getCostById(entry._id);
};

/**
 * Only the creator of an entry or an admin may change or delete it.
 */
const assertCanModify = (entry, user) => {
  const isAdmin = user.role === "admin";
  const isOwner = entry.createdBy.toString() === user._id.toString();

  if (!isAdmin && !isOwner) {
    throw new AppError("You can only modify your own cost entries", 403);
  }
};

/**
 * Updates a cost entry. Members may only update their own entries; admins
 * may update any entry. If team or service is changed, it must exist.
 */
const updateCost = async (id, data, user) => {
  // Not populated here so entry.createdBy is a plain ObjectId for the check.
  const entry = await CostEntry.findById(id);

  if (!entry) {
    throw new AppError("Cost entry not found", 404);
  }

  assertCanModify(entry, user);

  // Remember which month this entry counted towards BEFORE we change it,
  // so we can re-check the old month if the entry moves to another month.
  const previousState = {
    team: entry.team,
    service: entry.service,
    date: entry.date,
  };

  if (data.team !== undefined) {
    const teamExists = await Team.exists({ _id: data.team });
    if (!teamExists) {
      throw new AppError("Team not found", 404);
    }
    entry.team = data.team;
  }

  if (data.service !== undefined) {
    const serviceExists = await Service.exists({ _id: data.service });
    if (!serviceExists) {
      throw new AppError("Service not found", 404);
    }
    entry.service = data.service;
  }

  if (data.amount !== undefined) entry.amount = data.amount;
  if (data.currency !== undefined) entry.currency = data.currency;
  if (data.date !== undefined) entry.date = data.date;
  if (data.notes !== undefined) entry.notes = data.notes;

  await entry.save();

  // Re-check budgets using the entry's NEW values.
  await alertService.checkBudgetThresholds(entry);

  // If the entry moved to another team, service or month/year, the previous
  // budget(s) were affected too, so re-check the old values as well. This
  // also clears alerts for old budgets whose spend is now below threshold.
  const movedToAnotherMonth =
    previousState.date.getUTCMonth() !== entry.date.getUTCMonth() ||
    previousState.date.getUTCFullYear() !== entry.date.getUTCFullYear();
  const movedToAnotherTeam =
    previousState.team.toString() !== entry.team.toString();
  const movedToAnotherService =
    previousState.service.toString() !== entry.service.toString();

  if (movedToAnotherMonth || movedToAnotherTeam || movedToAnotherService) {
    // previousState has the old team, service and date - exactly what
    // checkBudgetThresholds needs to evaluate the old budgets.
    await alertService.checkBudgetThresholds(previousState);
  }

  return getCostById(entry._id);
};

/**
 * Deletes a cost entry. Members may only delete their own entries;
 * admins may delete any entry.
 */
const deleteCost = async (id, user) => {
  const entry = await CostEntry.findById(id);

  if (!entry) {
    throw new AppError("Cost entry not found", 404);
  }

  assertCanModify(entry, user);

  await entry.deleteOne();

  // Spending for this team/service/month just dropped, so re-check the
  // affected budgets. Re-checking reconciles alerts: it can never create a
  // new alert, and removes alerts that are no longer justified.
  await alertService.checkBudgetThresholds(entry);

  await entry.populate(POPULATE);

  return entry;
};

module.exports = {
  buildCostQuery,
  listCosts,
  getCostById,
  createCost,
  updateCost,
  deleteCost,
};
