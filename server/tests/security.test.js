const request = require("supertest");

const app = require("../server");
const Team = require("../models/Team");
const Service = require("../models/Service");
const { createAdmin, getAuthHeader } = require("./helpers");

describe("Security basics", () => {
  describe("POST /api/auth/login rate limit", () => {
    test("allows 10 attempts in the window and blocks the 11th with 429", async () => {
      const attemptLogin = () =>
        request(app).post("/api/auth/login").send({
          email: "nobody@example.com",
          password: "WrongPassword123!",
        });

      for (let attempt = 1; attempt <= 10; attempt += 1) {
        const res = await attemptLogin();
        expect(res.status).toBe(401);
      }

      const blocked = await attemptLogin();
      expect(blocked.status).toBe(429);
      expect(blocked.body).toEqual({
        success: false,
        message: "Too many login attempts, please try again in 15 minutes",
        errors: null,
      });
      expect(
        blocked.headers["ratelimit"] ||
          blocked.headers["ratelimit-policy"] ||
          blocked.headers["retry-after"]
      ).toBeDefined();
    });
  });

  describe("password hash exposure", () => {
    test("team, cost and auth responses never include password hashes", async () => {
      const { user: admin, token } = await createAdmin({ email: "admin@example.com" });
      const auth = getAuthHeader(token);

      const team = await Team.create({ name: "Platform", createdBy: admin._id });
      const service = await Service.create({
        name: "EC2",
        provider: "AWS",
        category: "compute",
      });

      const created = await request(app)
        .post("/api/costs")
        .set(auth)
        .send({
          team: team._id.toString(),
          service: service._id.toString(),
          amount: 100,
          date: "2026-12-01",
          notes: "Security check",
        })
        .expect(201);

      const costId = created.body.data._id;

      const responses = await Promise.all([
        request(app).get("/api/auth/me").set(auth),
        request(app).get("/api/teams").set(auth),
        request(app).get(`/api/teams/${team._id}`).set(auth),
        request(app).get("/api/services").set(auth),
        request(app).get("/api/costs").set(auth),
        request(app).get(`/api/costs/${costId}`).set(auth),
      ]);

      responses.forEach((res) => {
        expect(res.status).toBe(200);
        const body = JSON.stringify(res.body);
        expect(body).not.toMatch(/"password"/);
        expect(body).not.toContain("$2a$");
        expect(body).not.toContain("$2b$");
        expect(body).not.toContain("$2y$");
      });

      // Populated creator fields contain only safe fields.
      expect(responses[1].body.data[0].createdBy).toEqual({
        _id: admin._id.toString(),
        name: admin.name,
        email: "admin@example.com",
        role: "admin",
      });
      expect(responses[4].body.data[0].createdBy).not.toHaveProperty("password");
    });
  });
});
