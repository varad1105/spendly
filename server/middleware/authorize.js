const AppError = require("../utils/AppError");

/**
 * authorize("admin") or authorize("admin", "member")
 *
 * Returns middleware that only lets through users whose role is in the
 * allowed list. Must run AFTER protect, because it relies on req.user.
 *
 * Example: router.post("/", protect, authorize("admin"), createService)
 */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) {
    // Defensive check: authorize was used without protect first.
    return next(new AppError("Not authorized, please log in", 401));
  }

  if (!roles.includes(req.user.role)) {
    return next(
      new AppError("You do not have permission to perform this action", 403)
    );
  }

  next();
};

module.exports = { authorize };
