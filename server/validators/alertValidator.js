const Joi = require("joi");

// Query-string rules for GET /api/alerts.
// unread=true -> only unread alerts; anything else (or omitted) -> all alerts.
const listAlertsQuerySchema = Joi.object({
  unread: Joi.boolean().default(false),
});

module.exports = { listAlertsQuerySchema };
