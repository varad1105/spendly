// Test environment values. Jest loads this file before any test file, so these
// are set before server.js (and dotenv) are required. dotenv does not override
// variables that already exist, so the test secret wins over server/.env.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "spendly_test_jwt_secret";
process.env.JWT_EXPIRES_IN = "1h";
