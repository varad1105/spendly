module.exports = {
  testEnvironment: "node",
  // setupFiles runs first so test env variables exist before app modules load.
  setupFiles: ["<rootDir>/tests/setupEnv.js"],
  // Connects to in-memory MongoDB and clears collections between tests.
  setupFilesAfterEnv: ["<rootDir>/tests/setupDb.js"],
  // First run may download the MongoDB binary, so allow extra time.
  testTimeout: 30000,
};
