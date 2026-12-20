const jwt = require("jsonwebtoken");

/**
 * Creates a signed JWT for a user.
 * Payload: { id, role }  - enough to identify the user; we still reload
 * the user from the database on each protected request.
 * Expiry comes from JWT_EXPIRES_IN (e.g. "7d"), defaulting to 7 days.
 */
const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    // Fail loudly instead of signing tokens with an undefined secret.
    throw new Error("JWT_SECRET is not defined in the environment");
  }

  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
};

module.exports = generateToken;
