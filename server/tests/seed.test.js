const request = require("supertest");

const app = require("../server");
const User = require("../models/User");
const Team = require("../models/Team");
const Service = require("../models/Service");
const CostEntry = require("../models/CostEntry");
const Budget = require("../models/Budget");
const Alert = require("../models/Alert");
const { DEMO_ACCOUNTS, seedDatabase } = require("../seed");

describe("seedDatabase", () => {
  test("clears existing data and inserts the demo dataset with alerts", async () => {
    // Pre-existing data must be removed by the seed.
    await User.create({
      name: "Old User",
      email: "old@example.com",
      password: "OldPassword123!",
      role: "member",
    });

    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    try {
      await seedDatabase();
    } finally {
      logSpy.mockRestore();
    }

    // Users: admin + member with the known demo passwords hashed.
    expect(await User.countDocuments()).toBe(2);
    const admin = await User.findOne({ email: DEMO_ACCOUNTS.admin.email }).select("+password");
    const member = await User.findOne({ email: DEMO_ACCOUNTS.member.email }).select("+password");
    expect(admin).not.toBeNull();
    expect(member).not.toBeNull();
    expect(admin.role).toBe("admin");
    expect(member.role).toBe("member");
    expect(admin.password).not.toBe(DEMO_ACCOUNTS.admin.password);
    expect(await admin.comparePassword(DEMO_ACCOUNTS.admin.password)).toBe(true);
    expect(await member.comparePassword(DEMO_ACCOUNTS.member.password)).toBe(true);
    expect(await User.exists({ email: "old@example.com" })).toBeNull();

    // 3 teams, 7 services across AWS/Azure/GCP.
    expect(await Team.countDocuments()).toBe(3);
    const services = await Service.find();
    expect(services).toHaveLength(7);
    expect(new Set(services.map((service) => service.provider))).toEqual(
      new Set(["AWS", "Azure", "GCP"])
    );

    // About 6 months of entries spread across all teams and services.
    const entries = await CostEntry.find();
    expect(entries.length).toBe(6 * 3 * 7);
    const entryMonths = new Set(
      entries.map((entry) => `${entry.date.getUTCFullYear()}-${entry.date.getUTCMonth()}`)
    );
    expect(entryMonths.size).toBe(6);
    expect(new Set(entries.map((entry) => entry.team.toString())).size).toBe(3);
    expect(new Set(entries.map((entry) => entry.service.toString())).size).toBe(7);

    // Budgets for each team for the current month, plus one service budget.
    const now = new Date();
    const budgets = await Budget.find();
    expect(budgets).toHaveLength(4);
    expect(budgets.filter((budget) => budget.service == null)).toHaveLength(3);
    budgets.forEach((budget) => {
      expect(budget.month).toBe(now.getUTCMonth() + 1);
      expect(budget.year).toBe(now.getUTCFullYear());
    });

    // The alert check produced warning and critical alerts.
    const alerts = await Alert.find();
    expect(alerts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(alerts.map((alert) => alert.level))).toEqual(
      new Set(["warning", "critical"])
    );

    // The printed demo credentials work through the real login route.
    const loginRes = await request(app).post("/api/auth/login").send({
      email: DEMO_ACCOUNTS.admin.email,
      password: DEMO_ACCOUNTS.admin.password,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe("admin");
    expect(loginRes.body.data.user).not.toHaveProperty("password");
  });
});
