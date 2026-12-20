const costService = require("../services/costService");

/**
 * GET /api/costs  (any logged-in user)
 * Supports ?team=&service=&provider=&from=&to=&page=&limit=&sort=
 * Returns { success, data, total, page, pages }.
 */
const getCosts = async (req, res) => {
  // req.query was validated and cleaned by validate(listCostsQuerySchema, "query").
  const { page, limit, sort, ...filters } = req.query;

  const result = await costService.listCosts(filters, { page, limit, sort });

  res.status(200).json({
    success: true,
    ...result,
  });
};

/**
 * GET /api/costs/:id  (any logged-in user)
 */
const getCostById = async (req, res) => {
  const entry = await costService.getCostById(req.params.id);

  res.status(200).json({
    success: true,
    data: entry,
  });
};

/**
 * POST /api/costs  (any logged-in user)
 * createdBy is always the logged-in user.
 */
const createCost = async (req, res) => {
  const entry = await costService.createCost(req.body, req.user._id);

  res.status(201).json({
    success: true,
    data: entry,
  });
};

/**
 * PUT /api/costs/:id  (creator of the entry, or an admin)
 */
const updateCost = async (req, res) => {
  const entry = await costService.updateCost(req.params.id, req.body, req.user);

  res.status(200).json({
    success: true,
    data: entry,
  });
};

/**
 * DELETE /api/costs/:id  (creator of the entry, or an admin)
 */
const deleteCost = async (req, res) => {
  const entry = await costService.deleteCost(req.params.id, req.user);

  res.status(200).json({
    success: true,
    message: "Cost entry deleted successfully",
    data: entry,
  });
};

module.exports = {
  getCosts,
  getCostById,
  createCost,
  updateCost,
  deleteCost,
};
