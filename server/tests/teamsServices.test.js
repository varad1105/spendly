const request = require("supertest");

const app = require("../server");
const Team = require("../models/Team");
const Service = require("../models/Service");
const CostEntry = require("../models/CostEntry");
const Budget = require("../models/Budget");
const { createAdmin, createMember, getAuthHeader } = require("./helpers");

const currentPeriod = () => {
  const now = new Date();
  return { month: now.getUTCMonth() + 1, year: now.getUTCFullYear() };
};

describe("Teams and services routes", () => {
  let admin;
  let member;

  beforeEach(async () => {
    admin = await createAdmin();
    member = await createMember();
  });

  describe("teams", () => {
    test("admin can create, list, fetch and update a team", async () => {
      const created = await request(app)
        .post("/api/teams")
        .set(getAuthHeader(admin.token))
        .send({ name: "Platform", description: "Core infra" });

      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        name: "Platform",
        description: "Core infra",
      });

      const list = await request(app)
        .get("/api/teams")
        .set(getAuthHeader(member.token));
      expect(list.status).toBe(200);
      expect(list.body.count).toBe(1);

      const fetched = await request(app)
        .get(`/api/teams/${created.body.data._id}`)
        .set(getAuthHeader(member.token));
      expect(fetched.status).toBe(200);

      const updated = await request(app)
        .put(`/api/teams/${created.body.data._id}`)
        .set(getAuthHeader(admin.token))
        .send({ name: "Platform Engineering", description: "" });
      expect(updated.status).toBe(200);
      expect(updated.body.data.name).toBe("Platform Engineering");
      expect(updated.body.data.description).toBe("");
    });

    test("rejects duplicate team names and non-admin writes", async () => {
      await request(app)
        .post("/api/teams")
        .set(getAuthHeader(admin.token))
        .send({ name: "Platform" });

      const duplicate = await request(app)
        .post("/api/teams")
        .set(getAuthHeader(admin.token))
        .send({ name: "Platform" });
      expect(duplicate.status).toBe(409);

      const forbidden = await request(app)
        .post("/api/teams")
        .set(getAuthHeader(member.token))
        .send({ name: "Member Team" });
      expect(forbidden.status).toBe(403);

      const forbiddenUpdate = await request(app)
        .put(`/api/teams/${(await Team.findOne({ name: "Platform" }))._id}`)
        .set(getAuthHeader(member.token))
        .send({ name: "Hacked" });
      expect(forbiddenUpdate.status).toBe(403);
    });

    test("deletes a team that is not referenced by anything", async () => {
      const team = await request(app)
        .post("/api/teams")
        .set(getAuthHeader(admin.token))
        .send({ name: "Temporary" });

      const res = await request(app)
        .delete(`/api/teams/${team.body.data._id}`)
        .set(getAuthHeader(admin.token));

      expect(res.status).toBe(200);
      expect(await Team.findById(team.body.data._id)).toBeNull();
    });

    test("refuses to delete a team that still has a budget (no orphan budgets)", async () => {
      const team = await Team.create({ name: "Budgeted", createdBy: admin.user._id });
      const budget = await Budget.create({
        team: team._id,
        service: null,
        monthlyLimit: 1000,
        ...currentPeriod(),
      });

      const res = await request(app)
        .delete(`/api/teams/${team._id}`)
        .set(getAuthHeader(admin.token));

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/budgets still reference/i);
      expect(await Team.findById(team._id)).not.toBeNull();
      expect(await Budget.findById(budget._id)).not.toBeNull();
    });

    test("refuses to delete a team that still has cost entries", async () => {
      const team = await Team.create({ name: "Active", createdBy: admin.user._id });
      const service = await Service.create({
        name: "EC2",
        provider: "AWS",
        category: "compute",
      });
      await CostEntry.create({
        team: team._id,
        service: service._id,
        amount: 50,
        date: new Date(),
        createdBy: admin.user._id,
      });

      const res = await request(app)
        .delete(`/api/teams/${team._id}`)
        .set(getAuthHeader(admin.token));

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/cost entries still reference/i);
      expect(await Team.findById(team._id)).not.toBeNull();
    });
  });

  describe("services", () => {
    test("admin can create, update and delete an unused service", async () => {
      const created = await request(app)
        .post("/api/services")
        .set(getAuthHeader(admin.token))
        .send({ name: "EC2", provider: "AWS", category: "compute" });

      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        name: "EC2",
        provider: "AWS",
        category: "compute",
      });

      const duplicate = await request(app)
        .post("/api/services")
        .set(getAuthHeader(admin.token))
        .send({ name: "EC2", provider: "AWS", category: "compute" });
      expect(duplicate.status).toBe(409);

      const updated = await request(app)
        .put(`/api/services/${created.body.data._id}`)
        .set(getAuthHeader(admin.token))
        .send({ category: "network" });
      expect(updated.status).toBe(200);
      expect(updated.body.data.category).toBe("network");

      const deleted = await request(app)
        .delete(`/api/services/${created.body.data._id}`)
        .set(getAuthHeader(admin.token));
      expect(deleted.status).toBe(200);
      expect(await Service.findById(created.body.data._id)).toBeNull();
    });

    test("refuses to delete a service that still has a budget (no orphan budgets)", async () => {
      const team = await Team.create({ name: "Platform", createdBy: admin.user._id });
      const service = await Service.create({
        name: "S3",
        provider: "AWS",
        category: "storage",
      });
      const budget = await Budget.create({
        team: team._id,
        service: service._id,
        monthlyLimit: 100,
        ...currentPeriod(),
      });

      const res = await request(app)
        .delete(`/api/services/${service._id}`)
        .set(getAuthHeader(admin.token));

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/budgets still reference/i);
      expect(await Service.findById(service._id)).not.toBeNull();
      expect(await Budget.findById(budget._id)).not.toBeNull();
    });

    test("refuses to delete a service referenced by cost entries", async () => {
      const team = await Team.create({ name: "Platform", createdBy: admin.user._id });
      const service = await Service.create({
        name: "RDS",
        provider: "AWS",
        category: "database",
      });
      await CostEntry.create({
        team: team._id,
        service: service._id,
        amount: 20,
        date: new Date(),
        createdBy: admin.user._id,
      });

      const res = await request(app)
        .delete(`/api/services/${service._id}`)
        .set(getAuthHeader(admin.token));

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/cost entries still reference/i);
      expect(await Service.findById(service._id)).not.toBeNull();
    });

    test("rejects non-admin writes and malformed ids", async () => {
      const forbidden = await request(app)
        .post("/api/services")
        .set(getAuthHeader(member.token))
        .send({ name: "EC2", provider: "AWS", category: "compute" });
      expect(forbidden.status).toBe(403);

      const badId = await request(app)
        .get("/api/services/not-an-id")
        .set(getAuthHeader(member.token));
      expect(badId.status).toBe(400);
    });
  });
});
