const serviceService = require("../services/serviceService");

/**
 * GET /api/services  (any logged-in user)
 */
const getServices = async (req, res) => {
  const services = await serviceService.getServices();

  res.status(200).json({
    success: true,
    count: services.length,
    data: services,
  });
};

/**
 * GET /api/services/:id  (any logged-in user)
 */
const getServiceById = async (req, res) => {
  const service = await serviceService.getServiceById(req.params.id);

  res.status(200).json({
    success: true,
    data: service,
  });
};

/**
 * POST /api/services  (admin only)
 */
const createService = async (req, res) => {
  const service = await serviceService.createService(req.body);

  res.status(201).json({
    success: true,
    data: service,
  });
};

/**
 * PUT /api/services/:id  (admin only)
 */
const updateService = async (req, res) => {
  const service = await serviceService.updateService(req.params.id, req.body);

  res.status(200).json({
    success: true,
    data: service,
  });
};

/**
 * DELETE /api/services/:id  (admin only)
 */
const deleteService = async (req, res) => {
  const service = await serviceService.deleteService(req.params.id);

  res.status(200).json({
    success: true,
    message: "Service deleted successfully",
    data: service,
  });
};

module.exports = {
  getServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
};
