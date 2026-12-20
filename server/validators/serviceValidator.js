const Joi = require("joi");

// Keep these lists in sync with the enums in models/Service.js.
const PROVIDERS = ["AWS", "Azure", "GCP", "Other"];
const CATEGORIES = ["compute", "storage", "database", "network", "other"];

const createServiceSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  // provider and category are optional and fall back to the same defaults
  // as the Mongoose schema.
  provider: Joi.string().valid(...PROVIDERS).default("Other"),
  category: Joi.string().valid(...CATEGORIES).default("other"),
});

const updateServiceSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  provider: Joi.string().valid(...PROVIDERS),
  category: Joi.string().valid(...CATEGORIES),
}).min(1).messages({
  "object.min": "At least one field (name, provider or category) must be provided",
});

module.exports = { createServiceSchema, updateServiceSchema, PROVIDERS, CATEGORIES };
