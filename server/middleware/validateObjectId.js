const AppError = require("../utils/AppError");

// A 24-character hexadecimal string is the canonical form of a MongoDB ObjectId.
// Note: mongoose.isValidObjectId() alone also accepts any 12-character string
// (it treats it as 12 raw bytes), which is wrong for URL ids - so we use a regex.
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Validates that req.params[paramName] is a well-formed ObjectId.
 * Usage: router.get("/:id", validateObjectId(), asyncHandler(getTeamById))
 *
 * Without this check, Mongoose would throw a CastError deep in the query;
 * this middleware catches bad ids early and returns a clear 400.
 */
const validateObjectId = (paramName = "id") => (req, res, next) => {
  const value = req.params[paramName];

  if (!OBJECT_ID_REGEX.test(value)) {
    return next(new AppError(`Invalid ${paramName}: ${value}`, 400));
  }

  next();
};

module.exports = validateObjectId;
