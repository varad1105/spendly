const Joi = require("joi");

// Query-string rules for GET /api/dashboard/by-service and /by-team.
// Both dates are optional: with no dates the totals cover all time.
const dateRangeQuerySchema = Joi.object({
  from: Joi.date().iso(),
  to: Joi.date().iso(),
}).custom((value, helpers) => {
  if (value.from && value.to && value.from > value.to) {
    return helpers.message({
      custom: '"from" must be earlier than or equal to "to"',
    });
  }
  return value;
});

// Query-string rules for GET /api/dashboard/trend.
// months = how many months to include, ending with the current month.
const trendQuerySchema = Joi.object({
  months: Joi.number().integer().min(1).max(24).default(6),
});

module.exports = { dateRangeQuerySchema, trendQuerySchema };
