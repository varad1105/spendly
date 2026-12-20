const request = require("supertest");

const app = require("../server");
const { createAdmin, createMember, getAuthHeader } = require("./helpers");

const dateOnly = (date) => date.toISOString().slice(0, 10);

const monthDate = (monthsOffset, day = 15) => {
  const now = new Date();
  const date = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthsOffset, day)
  );
  return dateOnly(date);
};

describe("Dashboard routes", () => {
  let admin;
  let teamA;
  let teamB;
  let ec2;
  let s3;

  beforeEach(async () => {
    admin = await createAdmin();
    await createMember();

    teamA = (
      await request(app)
        .post("/api/teams")
        .set(getAuthHeader(admin.token))
        .send({ name: "Platform" })
    ).body.data;
    teamB = (
      await request(app)
        .post("/api/teams")
        .set(getAuthHeader(admin.token))
        .send({ name: "Data" })
    ).body.data;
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
  });

  const createCost = (overrides = {}) =>
    request(app)
      .post("/api/costs")
      .set(getAuthHeader(admin.token))
      .send({
        team: teamA._id,
        service: ec2._id,
        amount: 100,
        date: monthDate(0),
        ...overrides,
      });

  test("summary totals this month/last month in USD and counts unread alerts", async () => {
    await createCost({ amount: 100, date: monthDate(0) });
    await createCost({ amount: 100, currency: "EUR", date: monthDate(0) }); // $108
    await createCost({ amount: 50, date: monthDate(-1) });

    const res = await request(app)
      .get("/api/dashboard/summary")
      .set(getAuthHeader(admin.token));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      thisMonth: 208,
      lastMonth: 50,
      percentChange: 316,
      unreadAlerts: 0,
    });
  });

  test("summary handles zero spend last month", async () => {
    const empty = await request(app)
      .get("/api/dashboard/summary")
      .set(getAuthHeader(admin.token));
    expect(empty.body.data).toMatchObject({
      thisMonth: 0,
      lastMonth: 0,
      percentChange: 0,
    });

    await createCost({ amount: 40, date: monthDate(0) });
    const res = await request(app)
      .get("/api/dashboard/summary")
      .set(getAuthHeader(admin.token));
    expect(res.body.data.percentChange).toBeNull();
  });

  test("by-service and by-team aggregate USD equivalents and respect date filters", async () => {
    await createCost({ team: teamA._id, service: ec2._id, amount: 100 });
    await createCost({ team: teamA._id, service: ec2._id, amount: 100, currency: "EUR" });
    await createCost({ team: teamB._id, service: s3._id, amount: 50 });
    await createCost({ team: teamB._id, service: s3._id, amount: 500, date: monthDate(-2) });

    const byService = await request(app)
      .get(`/api/dashboard/by-service?from=${monthDate(0, 1)}&to=${monthDate(0, 28)}`)
      .set(getAuthHeader(admin.token));
    expect(byService.status).toBe(200);
    expect(byService.body.data).toEqual([
      { name: "EC2", provider: "AWS", total: 208 },
      { name: "S3", provider: "AWS", total: 50 },
    ]);

    const byTeam = await request(app)
      .get("/api/dashboard/by-team")
      .set(getAuthHeader(admin.token));
    expect(byTeam.status).toBe(200);
    expect(byTeam.body.data).toEqual([
      { name: "Data", total: 550 },
      { name: "Platform", total: 208 },
    ]);

    const badRange = await request(app)
      .get("/api/dashboard/by-team?from=2026-12-10&to=2026-12-01")
      .set(getAuthHeader(admin.token));
    expect(badRange.status).toBe(400);
  });

  test("trend returns one bucket per requested month, oldest first", async () => {
    await createCost({ amount: 100, date: monthDate(0) });
    await createCost({ amount: 50, date: monthDate(-1) });

    const res = await request(app)
      .get("/api/dashboard/trend?months=3")
      .set(getAuthHeader(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.data.map((item) => item.total)).toEqual([0, 50, 100]);
    expect(res.body.data[2].label).toMatch(
      `${new Date().toLocaleString("en-US", { month: "short", timeZone: "UTC" })} ${new Date().getUTCFullYear()}`
    );

    const tooMany = await request(app)
      .get("/api/dashboard/trend?months=25")
      .set(getAuthHeader(admin.token));
    expect(tooMany.status).toBe(400);
  });

  test("budget-status matches /api/budgets/status and includes USD-converted spend and alerts", async () => {
    const budget = await request(app)
      .post("/api/budgets")
      .set(getAuthHeader(admin.token))
      .send({
        team: teamA._id,
        service: null,
        monthlyLimit: 250,
        month: new Date().getUTCMonth() + 1,
        year: new Date().getUTCFullYear(),
      });
    expect(budget.status).toBe(201);

    await createCost({ amount: 100 }); // $100
    await createCost({ amount: 100, currency: "EUR" }); // $108 -> total $208 = 83.2%

    const [dashboardRes, budgetsRes, summaryRes] = await Promise.all([
      request(app).get("/api/dashboard/budget-status").set(getAuthHeader(admin.token)),
      request(app).get("/api/budgets/status").set(getAuthHeader(admin.token)),
      request(app).get("/api/dashboard/summary").set(getAuthHeader(admin.token)),
    ]);

    expect(dashboardRes.body.data).toEqual(budgetsRes.body.data);
    expect(dashboardRes.body.data[0]).toMatchObject({
      spent: 208,
      remaining: 42,
      percentUsed: 83.2,
      status: "yellow",
    });
    expect(summaryRes.body.data.thisMonth).toBe(208);
    expect(summaryRes.body.data.unreadAlerts).toBe(1);
  });
});
