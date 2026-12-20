const User = require("../models/User");
const AppError = require("../utils/AppError");
const generateToken = require("../utils/generateToken");

/**
 * POST /api/auth/register
 * Creates a new member account and returns the user plus a JWT,
 * so the client can log the user in immediately after registering.
 */
const register = async (req, res) => {
  // req.body is already validated, trimmed and lowercased by validate().
  const { name, email, password } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new AppError("Email is already registered", 409);
  }

  // The pre-save hook hashes the password before it is stored.
  const user = await User.create({ name, email, password });

  const token = generateToken(user);

  res.status(201).json({
    success: true,
    data: { user, token },
  });
};

/**
 * POST /api/auth/login
 * Checks the credentials and returns the user plus a JWT.
 */
const login = async (req, res) => {
  const { email, password } = req.body;

  // password has select: false in the schema, so we must ask for it explicitly.
  const user = await User.findOne({ email }).select("+password");

  // Same message whether the email does not exist or the password is wrong.
  // This prevents attackers from discovering which emails are registered.
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError("Invalid email or password", 401);
  }

  const token = generateToken(user);

  // toJSON() removes the password hash before sending the response.
  res.status(200).json({
    success: true,
    data: { user, token },
  });
};

/**
 * GET /api/auth/me
 * Returns the currently logged-in user. `protect` middleware has already
 * verified the token and placed the user on req.user.
 */
const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    data: { user: req.user },
  });
};

module.exports = { register, login, getMe };
