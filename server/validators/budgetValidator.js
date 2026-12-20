const Joi = require("joi");

// A MongoDB ObjectId as a 24-character hex string.
const objectId = Joi.string()
  .pattern(/^[0-9a-fA-F]{24}$/)
  .messages({ "string.pattern.base": "{{#label}} must be a valid id" });

const createBudgetSchema = Joi.object({
  team: objectId.required(),
  // Omit "service" (or send null) for a team-wide budget.
  service: objectId.allow(null).default(null),
  monthlyLimit: Joi.number().min(0.01).required(),
  month: Joi.number().integer().min(1).max(12).required(),
  year: Joi.number().integer().min(2000).max(2100).required(),
});

// Every field is optional on update, but at least one must be sent.
// Sending "service": null converts a service budget into a team-wide budget.
const updateBudgetSchema = Joi.object({
  team: objectId,
  service: objectId.allow(null),
  monthlyLimit: Joi.number().min(0.01),
  month: Joi.number().integer().min(1).max(12),
  year: Joi.number().integer().min(2000).max(2100),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided to update",
  });

module.exports = { createBudgetSchema, updateBudgetSchema };
