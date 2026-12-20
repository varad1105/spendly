const AppError = require("../utils/AppError");

/**
 * validate(schema, source = "body") returns an Express middleware that
 * checks req[source] (body, params or query) against a Joi schema.
 *
 * - abortEarly: false  -> collect ALL errors, not just the first one.
 * - stripUnknown: true -> silently drop fields not in the schema
 *                         (e.g. someone sending "role" on register).
 * - On failure: passes a 400 AppError whose `errors` object maps
 *   each invalid field to a readable message.
 * - On success: replaces req[source] with the cleaned value
 *   (trimmed strings, lowercased email, etc.).
 */
const validate = (schema, source = "body") => (req, res, next) => {
  const { error, value } = schema.validate(req[source], {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const errors = {};

    // error.details is an array like:
    // [{ path: ["email"], message: '"email" must be a valid email' }]
    error.details.forEach((detail) => {
      const field = detail.path.join(".") || source;
      errors[field] = detail.message;
    });

    return next(new AppError("Validation failed", 400, errors));
  }

  // In Express 5, req.query is a getter that re-parses the URL on every
  // access, so mutating it in place would not persist. Defining an own
  // property on the request replaces that getter with our validated object
  // (with numbers converted and defaults applied).
  if (source === "query") {
    Object.defineProperty(req, "query", {
      value,
      writable: true,
      configurable: true,
    });
  } else {
    req[source] = value;
  }

  next();
};

module.exports = validate;
