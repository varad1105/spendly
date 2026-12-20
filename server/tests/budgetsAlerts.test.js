const request = require("supertest");

const app = require("../server");
const Alert = require("../models/Alert");
const Budget = require("../models/Budget");
const { createAdmin, createMember, getAuthHeader } = require("./helpers");

const now = new Date();
const CURRENT_MONTH = now.getUTCMonth() + 1;
const CURRENT_YEAR = now.getUTCFullYear();
const CURRENT_DATE = `${CURRENT_YEAR}-${String(CURRENT_MONTH).padStart(2, "0")}-15`;

const previousMonthDate = () => {
  const date = new Date(Date.UTC(CURRENT_YEAR, CURRENT_MONTH - 2, 15));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-15`;
};

describe("Budgets and alerts", () => {
  let admin;
  let member;
  let teamA;
  let teamB;
  let ec2;
  let s3;

  beforeEach(async () => {
    admin = await createAdmin();
    member = await createMember();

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

  const createBudget = (overrides = {}, as = admin) =>
    request(app)
      .post("/api/budgets")
      .set(getAuthHeader(as.token))
      .send({
        team: teamA._id,
        service: null,
        monthlyLimit: 1000,
        month: CURRENT_MONTH,
        year: CURRENT_YEAR,
        ...overrides,
      });

  const createCost = (overrides = {}, as = member) =>
    request(app)
      .post("/api/costs")
      .set(getAuthHeader(as.token))
      .send({
        team: teamA._id,
        service: ec2._id,
        amount: 100,
        date: CURRENT_DATE,
        ...overrides,
      });

  const getAlerts = async (query = "") => {
    const res = await request(app)
      .get(`/api/alerts${query}`)
      .set(getAuthHeader(member.token));
    expect(res.status).toBe(200);
    return res.body.data;
  };

  test("budget CRUD, duplicate protection, permissions and status calculation", async () => {
    const forbidden = await createBudget({}, member);
    expect(forbidden.status).toBe(403);

    const created = await createBudget();
    expect(created.status).toBe(201);
    expect(created.body.data.team.name).toBe("Platform");
    expect(created.body.data.service).toBeNull();

    const duplicate = await createBudget();
    expect(duplicate.status).toBe(409);

    await createCost({ amount: 850 });

    const statusRes = await request(app)
      .get("/api/budgets/status")
      .set(getAuthHeader(member.token));
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data).toHaveLength(1);
    expect(statusRes.body.data[0]).toMatchObject({
      spent: 850,
      percentUsed: 85,
      status: "yellow",
      remaining: 150,
    });

    const updated = await request(app)
      .put(`/api/budgets/${created.body.data._id}`)
      .set(getAuthHeader(admin.token))
      .send({ monthlyLimit: 500 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.monthlyLimit).toBe(500);

    const deleted = await request(app)
      .delete(`/api/budgets/${created.body.data._id}`)
      .set(getAuthHeader(admin.token));
    expect(deleted.status).toBe(200);
    expect(await Budget.findById(created.body.data._id)).toBeNull();
    expect(await Alert.countDocuments()).toBe(0);
  });

  test("creating a budget for existing spend immediately creates the required alerts", async () => {
    // 90% spend exists BEFORE the budget.
    await createCost({ amount: 900 });
    const warningBudget = await createBudget({ monthlyLimit: 1000 });
    expect(warningBudget.status).toBe(201);

    let alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].level).toBe("warning");

    const budgetId = warningBudget.body.data._id;

    // Lowering the limit pushes usage to 180%: critical is added too.
    const lowered = await request(app)
      .put(`/api/budgets/${budgetId}`)
      .set(getAuthHeader(admin.token))
      .send({ monthlyLimit: 500 });
    expect(lowered.status).toBe(200);

    alerts = await getAlerts();
    expect(alerts.map((alert) => alert.level).sort()).toEqual(["critical", "warning"]);
    const warning = alerts.find((alert) => alert.level === "warning");
    const critical = alerts.find((alert) => alert.level === "critical");
    expect(warning.message).toContain("180%");
    expect(critical.message).toContain("180%");

    // Raising the limit makes the budget green again: stale alerts are cleared.
    const raised = await request(app)
      .put(`/api/budgets/${budgetId}`)
      .set(getAuthHeader(admin.token))
      .send({ monthlyLimit: 5000 });
    expect(raised.status).toBe(200);
    expect(await getAlerts()).toHaveLength(0);
  });

  test("creating a budget when spend is already >=100% creates warning and critical", async () => {
    await createCost({ amount: 1200 });
    const res = await createBudget({ monthlyLimit: 1000 });
    expect(res.status).toBe(201);

    const alerts = await getAlerts();
    expect(alerts.map((alert) => alert.level).sort()).toEqual(["critical", "warning"]);
    alerts.forEach((alert) => expect(alert.message).toContain("120%"));
  });

  test("a single cost jump past both thresholds creates warning and critical without duplicates", async () => {
    await createBudget({ monthlyLimit: 1000 });

    const costRes = await createCost({ amount: 1200 });
    expect(costRes.status).toBe(201);

    let alerts = await getAlerts();
    expect(alerts.map((alert) => alert.level).sort()).toEqual(["critical", "warning"]);

    // Another cost above the threshold must not duplicate existing alerts.
    await createCost({ amount: 100 });
    alerts = await getAlerts();
    expect(alerts).toHaveLength(2);
    expect(alerts.find((alert) => alert.level === "warning").message).toContain("130%");

    // Marking an alert read is preserved when the budget is edited but the
    // alert is still required.
    const warning = alerts.find((alert) => alert.level === "warning");
    const readRes = await request(app)
      .patch(`/api/alerts/${warning._id}/read`)
      .set(getAuthHeader(member.token));
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.isRead).toBe(true);

    await request(app)
      .put(`/api/budgets/${(await Budget.findOne())._id}`)
      .set(getAuthHeader(admin.token))
      .send({ monthlyLimit: 1500 }); // 1300 / 1500 = 86.67% -> warning only

    alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].level).toBe("warning");
    expect(alerts[0].isRead).toBe(true);
    expect(alerts[0].message).toContain("86.67%");

    const unread = await getAlerts("?unread=true");
    expect(unread).toHaveLength(0);
  });

  test("reducing or deleting spend clears alerts that are no longer justified", async () => {
    await createBudget({ monthlyLimit: 1000 });
    const costRes = await createCost({ amount: 1200 });
    expect(await Alert.countDocuments()).toBe(2);

    const costId = costRes.body.data._id;

    // Edit the entry down to 50%: both alerts must disappear.
    const reduced = await request(app)
      .put(`/api/costs/${costId}`)
      .set(getAuthHeader(member.token))
      .send({ amount: 500 });
    expect(reduced.status).toBe(200);
    expect(await getAlerts()).toHaveLength(0);

    // Back above 100%, then delete the entry: alerts disappear again.
    await request(app)
      .put(`/api/costs/${costId}`)
      .set(getAuthHeader(member.token))
      .send({ amount: 1100 });
    expect(await Alert.countDocuments()).toBe(2);

    const deleted = await request(app)
      .delete(`/api/costs/${costId}`)
      .set(getAuthHeader(member.token));
    expect(deleted.status).toBe(200);
    expect(await getAlerts()).toHaveLength(0);
  });

  test("moving a cost to another team/service/month reconciles both old and new budgets", async () => {
    await createBudget({ team: teamA._id, monthlyLimit: 1000 });
    await createBudget({ team: teamB._id, monthlyLimit: 1000 });

    const costRes = await createCost({ team: teamA._id, service: ec2._id, amount: 900 });
    const costId = costRes.body.data._id;

    let alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].team.name).toBe("Platform");

    // Move to team B: team A alert must clear, team B alert must be created.
    const movedTeam = await request(app)
      .put(`/api/costs/${costId}`)
      .set(getAuthHeader(admin.token))
      .send({ team: teamB._id });
    expect(movedTeam.status).toBe(200);

    alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].team.name).toBe("Data");

    // Move to last month: the current-month budget is no longer affected.
    const movedMonth = await request(app)
      .put(`/api/costs/${costId}`)
      .set(getAuthHeader(admin.token))
      .send({ date: previousMonthDate() });
    expect(movedMonth.status).toBe(200);
    expect(await getAlerts()).toHaveLength(0);

    // Service-scoped budgets: moving from EC2 to S3 moves the alert too.
    await request(app)
      .put(`/api/costs/${costId}`)
      .set(getAuthHeader(admin.token))
      .send({ team: teamA._id, service: ec2._id, date: CURRENT_DATE, amount: 450 });
    await createBudget({ team: teamA._id, service: ec2._id, monthlyLimit: 500 });
    await createBudget({ team: teamA._id, service: s3._id, monthlyLimit: 500 });

    // 450 spent on EC2 -> EC2 budget warning (and team-wide is below 80%).
    alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toContain("Platform - EC2");

    const movedService = await request(app)
      .put(`/api/costs/${costId}`)
      .set(getAuthHeader(admin.token))
      .send({ service: s3._id });
    expect(movedService.status).toBe(200);

    alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toContain("Platform - S3");
  });

  test("changing a budget's scope refreshes alert messages and invalid ids return 404", async () => {
    const budget = await createBudget({ service: ec2._id, monthlyLimit: 500 });
    await createCost({ amount: 450 });

    let alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toContain("Platform - EC2");

    const updated = await request(app)
      .put(`/api/budgets/${budget.body.data._id}`)
      .set(getAuthHeader(admin.token))
      .send({ service: null });
    expect(updated.status).toBe(200);

    alerts = await getAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toContain("Platform (all services)");

    const missingAlert = await request(app)
      .patch("/api/alerts/111111111111111111111111/read")
      .set(getAuthHeader(member.token));
    expect(missingAlert.status).toBe(404);

    const invalidBudget = await request(app)
      .post("/api/budgets")
      .set(getAuthHeader(admin.token))
      .send({
        team: teamA._id,
        service: null,
        monthlyLimit: 0,
        month: 13,
        year: 1999,
      });
    expect(invalidBudget.status).toBe(400);
  });
});
