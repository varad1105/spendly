const User = require("../models/User");
const generateToken = require("../utils/generateToken");

// Password every helper-created user gets. It is plain text here; the User
// pre-save hook hashes it before it reaches the database.
const DEFAULT_PASSWORD = "Password123!";

// Counter keeps default emails unique if a test creates more than one user.
let userCounter = 0;

/**
 * Creates a signed JWT for a user document. Used by the helpers below and
 * exported so tests can mint tokens for any user they create themselves.
 */
const getToken = (user) => generateToken(user);

/**
 * Creates any role of user directly in the database (bypassing the API) and
 * returns the user, the plain password and a ready-to-use JWT.
 */
const createUser = async ({ role = "member", name, email, password = DEFAULT_PASSWORD } = {}) => {
  userCounter += 1;

  const user = await User.create({
    name: name || `Test ${role}`,
    email: email || `${role}${userCounter}@example.com`,
    password,
    role,
  });

  return { user, password, token: getToken(user) };
};

// Creates an admin user. Pass { name, email, password } to override defaults.
const createAdmin = (overrides = {}) =>
  createUser({ name: "Admin User", role: "admin", ...overrides });

// Creates a member user. Pass { name, email, password } to override defaults.
const createMember = (overrides = {}) =>
  createUser({ name: "Member User", role: "member", ...overrides });

// Builds the Authorization header expected by the `protect` middleware.
const getAuthHeader = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = {
  DEFAULT_PASSWORD,
  createAdmin,
  createMember,
  getToken,
  getAuthHeader,
};
