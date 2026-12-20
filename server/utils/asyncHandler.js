/**
 * Express does not automatically catch errors thrown inside async route
 * handlers, so we wrap every async controller with asyncHandler.
 *
 * Any rejected promise (or thrown error) is forwarded to next(error),
 * which sends it to our central error handler middleware.
 *
 * Usage: router.get("/", asyncHandler(async (req, res) => { ... }));
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
