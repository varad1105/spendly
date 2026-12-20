const dashboardService = require("../services/dashboardService");

/**
 * GET /api/dashboard/summary
 */
const getSummary = async (req, res) => {
  const summary = await dashboardService.getSummary();

  res.status(200).json({
    success: true,
    data: summary,
  });
};

/**
 * GET /api/dashboard/by-service?from&to
 */
const getByService = async (req, res) => {
  // req.query.from / req.query.to were validated and converted to Dates.
  const spending = await dashboardService.getSpendByService({
    from: req.query.from,
    to: req.query.to,
  });

  res.status(200).json({
    success: true,
    count: spending.length,
    data: spending,
  });
};

/**
 * GET /api/dashboard/by-team?from&to
 */
const getByTeam = async (req, res) => {
  const spending = await dashboardService.getSpendByTeam({
    from: req.query.from,
    to: req.query.to,
  });

  res.status(200).json({
    success: true,
    count: spending.length,
    data: spending,
  });
};

/**
 * GET /api/dashboard/trend?months=6
 */
const getTrend = async (req, res) => {
  // req.query.months is a number with a default of 6 (set by Joi).
  const trend = await dashboardService.getSpendTrend(req.query.months);

  res.status(200).json({
    success: true,
    count: trend.length,
    data: trend,
  });
};

/**
 * GET /api/dashboard/budget-status
 */
const getBudgetStatus = async (req, res) => {
  const statuses = await dashboardService.getBudgetStatus();

  res.status(200).json({
    success: true,
    count: statuses.length,
    data: statuses,
  });
};

module.exports = {
  getSummary,
  getByService,
  getByTeam,
  getTrend,
  getBudgetStatus,
};
