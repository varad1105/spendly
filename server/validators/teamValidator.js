const Joi = require("joi");

// Fields used when creating a team. createdBy is NOT accepted from the client;
// it is taken from the logged-in admin (req.user) in the service.
const createTeamSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  description: Joi.string().trim().max(500).allow(""),
});

// Fields used when updating a team. Every field is optional, but at least
// one must be present so an empty update is rejected.
const updateTeamSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  description: Joi.string().trim().max(500).allow(""),
}).min(1).messages({
  "object.min": "At least one field (name or description) must be provided",
});

module.exports = { createTeamSchema, updateTeamSchema };
