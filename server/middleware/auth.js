const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/User");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

/**
 * protect: requires a valid JWT in the Authorization header.
 *
 * Steps:
 *   1. Read "Authorization: Bearer <token>" and reject if missing.
 *   2. Verify the token's signature and expiry with JWT_SECRET.
 *   3. Load the user from the database (so deleted users are rejected
 *      and role changes take effect immediately).
 *   4. Attach the user to req.user and continue to the next middleware.
 *
 * Any failure produces a 401 via AppError.
 */
const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AppError("Not authorized, no token provided", 401);
  }

  // "Bearer abc.def.ghi" -> "abc.def.ghi"
  const token = authHeader.split(" ")[1];

  if (!token) {
    throw new AppError("Not authorized, no token provided", 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    // jwt.verify throws TokenExpiredError or JsonWebTokenError (bad signature,
    // malformed token, etc.). Translate both into clear 401 errors.
    if (error.name === "TokenExpiredError") {
      throw new AppError("Token has expired, please log in again", 401);
    }
    throw new AppError("Invalid token", 401);
  }

  // The payload must contain a valid ObjectId; otherwise treat it as a bad token.
  if (!decoded.id || !mongoose.isValidObjectId(decoded.id)) {
    throw new AppError("Invalid token", 401);
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    throw new AppError("The user for this token no longer exists", 401);
  }

  req.user = user;
  next();
});

module.exports = { protect };
