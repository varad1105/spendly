const Joi = require("joi");

/**
 * Registration input rules.
 * Note: "role" is intentionally NOT accepted here. If clients could pick
 * their own role, anyone could register as an admin. New users always start
 * as "member" (the schema default); admins are promoted deliberately.
 */
const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(50).required(),
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().min(8).max(128).required(),
});

/**
 * Login input rules.
 * Password only needs to be present - we do not enforce the 8-character
 * minimum here so a wrong short password gets the same generic
 * "Invalid email or password" message as any other wrong password.
 */
const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().required(),
});

module.exports = { registerSchema, loginSchema };
