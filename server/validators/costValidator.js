const Joi = require("joi");

const { PROVIDERS } = require("./serviceValidator");
const { SUPPORTED_CURRENCIES } = require("../utils/currency");

// A MongoDB ObjectId as a 24-character hex string.
const objectId = Joi.string()
  .pattern(/^[0-9a-fA-F]{24}$/)
  .messages({ "string.pattern.base": "{{#label}} must be a valid id" });

// Fields shared by create and update. Only create makes them required.
const costFields = {
  team: objectId,
  service: objectId,
  amount: Joi.number().min(0.01),
  currency: Joi.string()
    .trim()
    .uppercase()
    .valid(...SUPPORTED_CURRENCIES)
    .messages({ "any.only": "{{#label}} must be a supported currency" }),
  date: Joi.date().iso(),
  notes: Joi.string().trim().max(300).allow(""),
};

const createCostSchema = Joi.object({
  team: costFields.team.required(),
  service: costFields.service.required(),
  amount: costFields.amount.required(),
  currency: costFields.currency.default("USD"),
  date: costFields.date.required(),
  notes: costFields.notes.default(""),
});

const updateCostSchema = Joi.object(costFields)
  .min(1)
  .messages({
    "object.min": "At least one field must be provided to update",
  });

// Sort options we allow, e.g. "-date" = newest first, "amount" = cheapest first.
const SORT_OPTIONS = [
  "date",
  "-date",
  "amount",
  "-amount",
  "createdAt",
  "-createdAt",
  "updatedAt",
  "-updatedAt",
];

// Query-string rules for GET /api/costs.
// Joi converts "2" -> 2 and "2026-01-31" -> Date, and applies defaults.
const listCostsQuerySchema = Joi.object({
  team: objectId,
  service: objectId,
  provider: Joi.string().valid(...PROVIDERS),
  from: Joi.date().iso(),
  to: Joi.date().iso(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string().valid(...SORT_OPTIONS).default("-date"),
}).custom((value, helpers) => {
  // A range where "from" is after "to" can never match anything,
  // so reject it as a validation error instead of silently returning [].
  if (value.from && value.to && value.from > value.to) {
    return helpers.message({
      custom: '"from" must be earlier than or equal to "to"',
    });
  }
  return value;
});

module.exports = {
  createCostSchema,
  updateCostSchema,
  listCostsQuerySchema,
  SORT_OPTIONS,
};
