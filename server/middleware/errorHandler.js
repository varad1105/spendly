const AppError = require("../utils/AppError");

/**
 * Central error handler. Every error in the app ends up here and is
 * converted into a consistent JSON response:
 *
 *   { success: false, message: "...", errors: ... }
 *
 * Decision order (first match wins):
 *   1. AppError thrown by our own code -> use its statusCode as-is.
 *   2. Mongoose ValidationError       -> 422 with per-field messages.
 *   3. MongoDB duplicate key (11000)  -> 409 conflict.
 *   4. Mongoose CastError             -> 400 (e.g. invalid ObjectId).
 *   5. JWT errors                     -> 401 (invalid or expired token).
 *   6. Invalid JSON body (body-parser)-> 400.
 *   7. Anything else                  -> 500 generic server error.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = 500;
  let message = "Internal server error";
  let errors = null;

  // 1. Errors we deliberately threw with AppError
  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  }

  // 2. Mongoose validation failed (required field missing, enum mismatch, etc.)
  else if (err.name === "ValidationError") {
    statusCode = 422;
    message = "Validation failed";
    errors = {};

    // err.errors is an object: { fieldName: MongooseError }
    Object.values(err.errors).forEach((fieldError) => {
      errors[fieldError.path] = fieldError.message;
    });
  }

  // 3. Unique index violated (e.g. registering with an email that already exists)
  else if (err.code === 11000) {
    statusCode = 409;

    // err.keyValue looks like { email: "jane@example.com" }
    const duplicateFields = Object.keys(err.keyValue || {});
    const fieldList = duplicateFields.length > 0 ? duplicateFields.join(", ") : "field";

    message = `Duplicate value for ${fieldList}. Please use another value.`;
    errors = err.keyValue || null;
  }

  // 4. Invalid MongoDB ObjectId (e.g. /api/costs/not-a-valid-id)
  else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for ${err.path}`;
  }

  // 5. JWT verification problems (from jsonwebtoken)
  else if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid token";
  } else if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Token has expired";
  }

  // 6. Malformed JSON sent in the request body (thrown by express.json())
  else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON in request body";
  }

  // 7. Unexpected errors (bugs, database down, etc.)
  //    Log the full error for debugging, but never leak internals to the client.
  if (statusCode === 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors,
  });
};

module.exports = errorHandler;
