const request = require("supertest");

const app = require("../server");
const User = require("../models/User");
const {
  DEFAULT_PASSWORD,
  createAdmin,
  createMember,
  getAuthHeader,
} = require("./helpers");

const validRegistration = {
  name: "Jane Doe",
  email: "jane@example.com",
  password: "Password123!",
};

describe("Auth routes", () => {
  describe("POST /api/auth/register", () => {
    test("registers a new user and returns 201 with user and token", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send(validRegistration);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        _id: expect.any(String),
        name: validRegistration.name,
        email: validRegistration.email,
        role: "member",
      });
      expect(res.body.data.token).toEqual(expect.any(String));
      expect(res.body.data.token.split(".")).toHaveLength(3);
      // The password hash must never be returned to the client.
      expect(res.body.data.user).not.toHaveProperty("password");

      // The saved password is hashed, not plain text, and still verifies.
      const savedUser = await User.findOne({ email: validRegistration.email }).select("+password");
      expect(savedUser).not.toBeNull();
      expect(savedUser.password).not.toBe(validRegistration.password);
      expect(await savedUser.comparePassword(validRegistration.password)).toBe(true);
    });

    test("returns 409 when the email is already registered", async () => {
      await request(app)
        .post("/api/auth/register")
        .send(validRegistration)
        .expect(201);

      // A different name and capitalization must still collide on the email.
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          ...validRegistration,
          name: "Another Name",
          email: "JANE@example.com",
        });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        success: false,
        message: "Email is already registered",
        errors: null,
      });
      expect(await User.countDocuments()).toBe(1);
    });

    test("returns 400 for an invalid email", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ ...validRegistration, email: "not-an-email" });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Validation failed");
      expect(res.body.errors).toHaveProperty("email");
      expect(res.body.errors.email).toMatch(/valid email/i);
      expect(await User.countDocuments()).toBe(0);
    });
  });

  describe("POST /api/auth/login", () => {
    test("logs in with correct credentials and returns 200 with user and token", async () => {
      // Helpers create users directly in the database; this test covers the
      // admin helper and checks that login works for an existing account.
      const { user } = await createAdmin({ email: "admin@example.com" });

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: user.email, password: DEFAULT_PASSWORD });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        _id: user._id.toString(),
        email: "admin@example.com",
        role: "admin",
      });
      expect(res.body.data.user).not.toHaveProperty("password");
      expect(res.body.data.token).toEqual(expect.any(String));
      expect(res.body.data.token.split(".")).toHaveLength(3);
    });

    test("returns 401 for a wrong password", async () => {
      const { user } = await createMember({ email: "member@example.com" });

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: user.email, password: "WrongPassword123!" });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        success: false,
        message: "Invalid email or password",
        errors: null,
      });
    });
  });

  describe("GET /api/auth/me", () => {
    test("returns 401 when no token is provided", async () => {
      const res = await request(app).get("/api/auth/me");

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        success: false,
        message: "Not authorized, no token provided",
        errors: null,
      });
    });

    test("returns the logged-in user for a valid token", async () => {
      const { user, token } = await createMember({
        name: "Member User",
        email: "member@example.com",
      });

      const res = await request(app)
        .get("/api/auth/me")
        .set(getAuthHeader(token));

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        _id: user._id.toString(),
        name: "Member User",
        email: "member@example.com",
        role: "member",
      });
      expect(res.body.data.user).not.toHaveProperty("password");
    });
  });
});
