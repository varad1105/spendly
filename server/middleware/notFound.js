const AppError = require("../utils/AppError");

/**
 * Runs when no route matched the request.
 * It creates a 404 AppError and passes it to the central error handler,
 * so unknown routes get the same JSON error shape as everything else.
 */
const notFound = (req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

module.exports = notFound;
