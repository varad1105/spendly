/**
 * AppError is used for all errors we intentionally throw in our code
 * (validation failures, unauthorized requests, not found, conflicts, etc.).
 *
 * It extends the built-in Error class so it behaves like a normal error
 * (has a message and stack trace) while also carrying an HTTP status code
 * and optional field-level details that the error handler can send back.
 */
class AppError extends Error {
  /**
   * @param {string} message    Human-readable error message
   * @param {number} statusCode HTTP status code (e.g. 400, 401, 403, 404, 409)
   * @param {*}      [errors]   Optional extra details (e.g. { email: "Invalid email" })
   */
  constructor(message, statusCode, errors = null) {
    super(message);

    this.statusCode = statusCode;
    this.errors = errors;

    // Marks the error as "expected" / operational, as opposed to a bug.
    this.isOperational = true;

    // Keeps the stack trace clean by removing this constructor from it.
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
