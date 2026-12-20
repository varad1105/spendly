const express = require("express");

const { register, login, getMe } = require("../controllers/authController");
const validate = require("../middleware/validate");
const { protect } = require("../middleware/auth");
const { loginLimiter } = require("../middleware/rateLimiter");
const { registerSchema, loginSchema } = require("../validators/authValidator");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Public routes
router.post("/register", validate(registerSchema), asyncHandler(register));
// Rate limited: 10 attempts per 15 minutes per IP.
router.post("/login", loginLimiter, validate(loginSchema), asyncHandler(login));

// Protected route: requires a valid Bearer token
router.get("/me", protect, asyncHandler(getMe));

module.exports = router;
