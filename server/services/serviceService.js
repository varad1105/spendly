const Service = require("../models/Service");
const CostEntry = require("../models/CostEntry");
const Budget = require("../models/Budget");
const AppError = require("../utils/AppError");

/**
 * Returns all services, sorted by provider then name.
 */
const getServices = async () => {
  return Service.find().sort({ provider: 1, name: 1 });
};

/**
 * Returns one service by id, or throws 404 if it does not exist.
 */
const getServiceById = async (id) => {
  const service = await Service.findById(id);

  if (!service) {
    throw new AppError("Service not found", 404);
  }

  return service;
};

/**
 * Creates a service. The name + provider pair must be unique.
 */
const createService = async (data) => {
  const existingService = await Service.findOne({
    name: data.name,
    provider: data.provider,
  });

  if (existingService) {
    throw new AppError(
      `A service named "${data.name}" with provider "${data.provider}" already exists`,
      409
    );
  }

  return Service.create({
    name: data.name,
    provider: data.provider,
    category: data.category,
  });
};

/**
 * Updates a service's name, provider and/or category.
 */
const updateService = async (id, data) => {
  const service = await Service.findById(id);

  if (!service) {
    throw new AppError("Service not found", 404);
  }

  // Work out what the name and provider will be AFTER the update, so the
  // uniqueness check is correct even if only one of the two is changing.
  const nextName = data.name !== undefined ? data.name : service.name;
  const nextProvider = data.provider !== undefined ? data.provider : service.provider;

  // Only query the database if the unique pair is actually changing.
  if (nextName !== service.name || nextProvider !== service.provider) {
    const duplicate = await Service.findOne({
      name: nextName,
      provider: nextProvider,
      _id: { $ne: service._id },
    });

    if (duplicate) {
      throw new AppError(
        `A service named "${nextName}" with provider "${nextProvider}" already exists`,
        409
      );
    }
  }

  service.name = nextName;
  service.provider = nextProvider;

  if (data.category !== undefined) {
    service.category = data.category;
  }

  await service.save();

  return service;
};

/**
 * Deletes a service, unless cost entries still reference it.
 */
const deleteService = async (id) => {
  const service = await Service.findById(id);

  if (!service) {
    throw new AppError("Service not found", 404);
  }

  // Block deletion while cost entries or budgets still point at this service,
  // otherwise those documents would reference a service that no longer exists.
  const isInUse = await CostEntry.exists({ service: service._id });

  if (isInUse) {
    throw new AppError(
      "Cannot delete this service because cost entries still reference it",
      409
    );
  }

  const hasBudgets = await Budget.exists({ service: service._id });

  if (hasBudgets) {
    throw new AppError(
      "Cannot delete this service because budgets still reference it",
      409
    );
  }

  await service.deleteOne();

  return service;
};

module.exports = {
  getServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
};
