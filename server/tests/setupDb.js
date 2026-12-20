const os = require("os");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

// One in-memory MongoDB instance is shared by every test in a file.
let mongoServer;

// Start the in-memory database and connect Mongoose to it before any test runs.
beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  // The MongoDB driver normally loads `os` with a dynamic import(), which Jest's
  // CommonJS test runner blocks. Passing our own adapter avoids that import.
  await mongoose.connect(mongoServer.getUri(), {
    runtimeAdapters: { os },
  });
});

// Empty every collection after each test so tests never leak data into each other.
// Collections are wiped instead of dropped so unique indexes are kept.
afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);

  await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

// Close the connection and stop the database once all tests in the file finish.
afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
