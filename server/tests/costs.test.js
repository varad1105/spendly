const request = require("supertest");

const app = require("../server");
const CostEntry = require("../models/CostEntry");
const { createAdmin, createMember, getAuthHeader } = require("./helpers");

const dateOnly = (date) => date.toISOString().slice(0, 10);

describe("Costs routes", () => {
  let admin;
  let member;
  let teamA;
  let teamB;
  let ec2;
  let s3;
  let gce;

  beforeEach(async () => {
    admin = await createAdmin();
    member = await createMember();

    const teamsRes = await request(app)
      .post("/api/teams")
      .set(getAuthHeader(admin.token))
      .send({ name: "Platform" });
    teamA = teamsRes.body.data;

    const teamBRes = await request(app)
      .post("/api/teams")
      .set(getAuthHeader(admin.token))
      .send({ name: "Data" });
    teamB = teamBRes.body.data;

    ec2 = (
      await request(app)
        .post("/api/services")
        .set(getAuthHeader(admin.token))
        .send({ name: "EC2", provider: "AWS", category: "compute" })
    ).body.data;
    s3 = (
      await request(app)
        .post("/api/services")
        .set(getAuthHeader(admin.token))
        .send({ name: "S3", provider: "AWS", category: "storage" })
    ).body.data;
    gce = (
      await request(app)
        .post("/api/services")
        .set(getAuthHeader(admin.token))
        .send({ name: "Compute Engine", provider: "GCP", category: "compute" })
    ).body.data;
  });

  const createCost = (overrides = {}, as = member) =>
    request(app)
      .post("/api/costs")
      .set(getAuthHeader(as.token))
      .send({
        team: teamA._id,
        service: ec2._id,
        amount: 100,
        date: "2026-12-10",
        notes: "test entry",
        ...overrides,
      });

  test("creates a cost entry with populated refs and defaults to USD", async () => {
    const res = await createCost();

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      amount: 100,
      currency: "USD",
      amountUsd: 100,
      notes: "test entry",
    });
    expect(res.body.data.team.name).toBe("Platform");
    expect(res.body.data.service.name).toBe("EC2");
    expect(res.body.data.createdBy.email).toBe(member.user.email);
    expect(res.body.data).not.toHaveProperty("createdBy.password");
  });

  test("converts non-USD amounts to USD using fixed reference rates", async () => {
    const res = await createCost({ amount: 100, currency: "EUR" });

    expect(res.status).toBe(201);
    expect(res.body.data.currency).toBe("EUR");
    expect(res.body.data.amount).toBe(100);
    expect(res.body.data.amountUsd).toBe(108);

    // Values that round down to 0.00 USD are still valid cost entries.
    const tiny = await createCost({ amount: 0.01, currency: "JPY" });
    expect(tiny.status).toBe(201);
    expect(tiny.body.data.amountUsd).toBe(0);
  });

  test("rejects unsupported currencies and invalid payloads", async () => {
    const unsupported = await createCost({ currency: "XYZ" });
    expect(unsupported.status).toBe(400);
    expect(unsupported.body.errors).toHaveProperty("currency");

    const tooSmall = await createCost({ amount: 0 });
    expect(tooSmall.status).toBe(400);

    const invalidTeam = await createCost({ team: "111111111111111111111111" });
    expect(invalidTeam.status).toBe(404);

    const missingService = await createCost({ service: null });
    expect(missingService.status).toBe(400);
  });

  test("updates amountUsd when amount or currency changes and enforces ownership", async () => {
    const created = await createCost({ amount: 100, currency: "USD" }, admin);
    const id = created.body.data._id;

    const forbidden = await request(app)
      .put(`/api/costs/${id}`)
      .set(getAuthHeader(member.token))
      .send({ amount: 200 });
    expect(forbidden.status).toBe(403);

    const updated = await request(app)
      .put(`/api/costs/${id}`)
      .set(getAuthHeader(admin.token))
      .send({ amount: 100, currency: "GBP", notes: "updated" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.currency).toBe("GBP");
    expect(updated.body.data.amountUsd).toBe(127);
    expect(updated.body.data.notes).toBe("updated");

    // The creator (admin here) can also delete their entry.
    const deleted = await request(app)
      .delete(`/api/costs/${id}`)
      .set(getAuthHeader(admin.token));
    expect(deleted.status).toBe(200);
    expect(await CostEntry.findById(id)).toBeNull();
  });

  test("filters by team, service, provider, date range and supports sorting/pagination", async () => {
    await createCost({ team: teamA._id, service: ec2._id, amount: 300, date: "2026-12-01" });
    await createCost({ team: teamA._id, service: s3._id, amount: 100, date: "2026-12-05" });
    await createCost({ team: teamA._id, service: gce._id, amount: 200, date: "2026-12-10" });
    await createCost({ team: teamB._id, service: ec2._id, amount: 50, date: "2026-11-20" });

    const byProvider = await request(app)
      .get("/api/costs?provider=GCP")
      .set(getAuthHeader(member.token));
    expect(byProvider.status).toBe(200);
    expect(byProvider.body.total).toBe(1);
    expect(byProvider.body.data[0].service.provider).toBe("GCP");

    const byTeam = await request(app)
      .get(`/api/costs?team=${teamB._id}`)
      .set(getAuthHeader(member.token));
    expect(byTeam.body.total).toBe(1);
    expect(byTeam.body.data[0].amount).toBe(50);

    const byRange = await request(app)
      .get("/api/costs?from=2026-12-01&to=2026-12-05")
      .set(getAuthHeader(member.token));
    expect(byRange.body.total).toBe(2);

    const sorted = await request(app)
      .get("/api/costs?sort=-amount")
      .set(getAuthHeader(member.token));
    expect(sorted.body.data.map((entry) => entry.amount)).toEqual([300, 200, 100, 50]);

    const page1 = await request(app)
      .get("/api/costs?sort=-amount&page=1&limit=2")
      .set(getAuthHeader(member.token));
    expect(page1.body).toMatchObject({ total: 4, page: 1, pages: 2 });
    expect(page1.body.data).toHaveLength(2);

    const page2 = await request(app)
      .get("/api/costs?sort=-amount&page=2&limit=2")
      .set(getAuthHeader(member.token));
    expect(page2.body).toMatchObject({ total: 4, page: 2, pages: 2 });
    expect(page2.body.data.map((entry) => entry.amount)).toEqual([100, 50]);

    const invalidRange = await request(app)
      .get("/api/costs?from=2026-12-10&to=2026-12-01")
      .set(getAuthHeader(member.token));
    expect(invalidRange.status).toBe(400);
  });

  test("filters sort and date boundaries work with an invalid sort rejected", async () => {
    const badSort = await request(app)
      .get("/api/costs?sort=team")
      .set(getAuthHeader(member.token));
    expect(badSort.status).toBe(400);

    // A cost dated on the "to" day late in the UTC day is still included.
    await CostEntry.create({
      team: teamA._id,
      service: ec2._id,
      amount: 10,
      date: new Date("2026-12-31T23:59:59.000Z"),
      createdBy: member.user._id,
    });

    const res = await request(app)
      .get(`/api/costs?to=${dateOnly(new Date("2026-12-31T00:00:00.000Z"))}`)
      .set(getAuthHeader(member.token));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
  });
});
