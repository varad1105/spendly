const { rateLimit } = require("express-rate-limit");

/**
 * Limits POST /api/auth/login to 10 attempts per 15 minutes per IP address.
 * The 11th attempt within the window gets HTTP 429 with the same JSON error
 * shape as the rest of the API. Applied only to the login route.
 */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts, please try again in 15 minutes",
    errors: null,
  },
});

module.exports = { loginLimiter };
