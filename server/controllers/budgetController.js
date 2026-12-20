const budgetService = require("../services/budgetService");

/**
 * GET /api/budgets  (any logged-in user)
 */
const getBudgets = async (req, res) => {
  const budgets = await budgetService.getBudgets();

  res.status(200).json({
    success: true,
    count: budgets.length,
    data: budgets,
  });
};

/**
 * GET /api/budgets/status  (any logged-in user)
 * Each budget is returned with spent, remaining, percentUsed and status.
 */
const getBudgetStatus = async (req, res) => {
  const statuses = await budgetService.getBudgetsStatus();

  res.status(200).json({
    success: true,
    count: statuses.length,
    data: statuses,
  });
};

/**
 * GET /api/budgets/:id  (any logged-in user)
 */
const getBudgetById = async (req, res) => {
  const budget = await budgetService.getBudgetById(req.params.id);

  res.status(200).json({
    success: true,
    data: budget,
  });
};

/**
 * POST /api/budgets  (admin only)
 */
const createBudget = async (req, res) => {
  const budget = await budgetService.createBudget(req.body);

  res.status(201).json({
    success: true,
    data: budget,
  });
};

/**
 * PUT /api/budgets/:id  (admin only)
 */
const updateBudget = async (req, res) => {
  const budget = await budgetService.updateBudget(req.params.id, req.body);

  res.status(200).json({
    success: true,
    data: budget,
  });
};

/**
 * DELETE /api/budgets/:id  (admin only)
 */
const deleteBudget = async (req, res) => {
  const budget = await budgetService.deleteBudget(req.params.id);

  res.status(200).json({
    success: true,
    message: "Budget deleted successfully",
    data: budget,
  });
};

module.exports = {
  getBudgets,
  getBudgetStatus,
  getBudgetById,
  createBudget,
  updateBudget,
  deleteBudget,
};
