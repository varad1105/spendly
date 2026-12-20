// Seed script: clears the database and inserts demo data for Spendly.
// Run from the server folder with: npm run seed
//
// WARNING: this deletes every document in the Spendly collections before
// inserting the demo data. It refuses to run when NODE_ENV=production unless
// ALLOW_SEED=true is set explicitly.

// quiet: true stops dotenv from printing a startup banner to the console.
require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");

const connectDB = require("./config/db");
const User = require("./models/User");
const Team = require("./models/Team");
const Service = require("./models/Service");
const CostEntry = require("./models/CostEntry");
const Budget = require("./models/Budget");
const Alert = require("./models/Alert");
const { checkBudgetThresholds } = require("./services/alertService");

const DEMO_ACCOUNTS = {
  admin: {
    name: "Spendly Admin",
    email: "admin@spendly.com",
    password: "Admin@12345",
  },
  member: {
    name: "Spendly Member",
    email: "member@spendly.com",
    password: "Member@12345",
  },
};

// Team profile: `multiplier` scales the per-service base amounts, and
// `targetStatus` decides the team-wide budget limit for the current month.
const TEAM_SEEDS = [
  {
    name: "Platform Engineering",
    description: "Core cloud infrastructure, compute and shared platform services",
    multiplier: 1,
    targetStatus: "critical",
  },
  {
    name: "Data & Analytics",
    description: "Data warehouse, pipelines and reporting",
    multiplier: 0.85,
    targetStatus: "warning",
  },
  {
    name: "Product & Growth",
    description: "Customer-facing applications and growth experiments",
    multiplier: 0.55,
    targetStatus: "green",
  },
];

// 7 services across AWS, Azure and GCP. baseAmount is the approximate monthly
// cost for a team with multiplier 1.
const SERVICE_SEEDS = [
  { name: "EC2", provider: "AWS", category: "compute", baseAmount: 720 },
  { name: "S3", provider: "AWS", category: "storage", baseAmount: 110 },
  { name: "RDS", provider: "AWS", category: "database", baseAmount: 260 },
  { name: "Virtual Machines", provider: "Azure", category: "compute", baseAmount: 540 },
  { name: "Blob Storage", provider: "Azure", category: "storage", baseAmount: 95 },
  { name: "Compute Engine", provider: "GCP", category: "compute", baseAmount: 430 },
  { name: "BigQuery", provider: "GCP", category: "database", baseAmount: 180 },
];

const MONTHS_OF_HISTORY = 6;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Returns a date inside the month `monthsAgo` months before `today` (UTC).
 * Entries in the current month are never placed in the future.
 */
const getDateInMonth = (today, monthsAgo, seed) => {
  const year = today.getUTCFullYear();
  const monthIndex = today.getUTCMonth() - monthsAgo;
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));

  const entryYear = firstOfMonth.getUTCFullYear();
  const entryMonth = firstOfMonth.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(entryYear, entryMonth + 1, 0)).getUTCDate();
  const maxDay = monthsAgo === 0 ? Math.min(today.getUTCDate(), daysInMonth) : daysInMonth;
  const day = 1 + (seed % Math.max(1, maxDay));

  return new Date(Date.UTC(entryYear, entryMonth, day, 12, 0, 0));
};

const clearDatabase = async () => {
  await Promise.all([
    Alert.deleteMany({}),
    Budget.deleteMany({}),
    CostEntry.deleteMany({}),
    Service.deleteMany({}),
    Team.deleteMany({}),
    User.deleteMany({}),
  ]);
};

/**
 * Builds 6 months of cost entries: one entry per team, service and month.
 * Also returns the current-month spend totals (per team and per team+service)
 * so the budgets can be set to produce green, warning and critical states.
 */
const buildCostEntries = ({ today, admin, member, teams, services }) => {
  const entries = [];
  const teamSpend = new Map();
  const serviceSpend = new Map();

  for (let monthsAgo = 0; monthsAgo < MONTHS_OF_HISTORY; monthsAgo += 1) {
    for (let teamIndex = 0; teamIndex < teams.length; teamIndex += 1) {
      const team = teams[teamIndex];
      const teamSeed = TEAM_SEEDS[teamIndex];

      for (let serviceIndex = 0; serviceIndex < services.length; serviceIndex += 1) {
        const service = services[serviceIndex];
        const serviceSeed = SERVICE_SEEDS[serviceIndex];

        // A small deterministic variation (0.90 - 1.08) so each month differs.
        const variation =
          0.9 + ((monthsAgo * 5 + teamIndex * 3 + serviceIndex * 7) % 7) * 0.03;
        const amount = round2(
          serviceSeed.baseAmount * teamSeed.multiplier * variation
        );

        const seed = teamIndex * 11 + serviceIndex * 5 + monthsAgo * 3;
        const date = getDateInMonth(today, monthsAgo, seed);
        const monthName = MONTH_NAMES[date.getUTCMonth()];
        const createdBy =
          (monthsAgo + teamIndex + serviceIndex) % 2 === 0 ? admin._id : member._id;

        entries.push({
          team: team._id,
          service: service._id,
          amount,
          amountUsd: amount, // every seeded entry is USD
          currency: "USD",
          date,
          notes: `${service.name} usage for ${monthName} ${date.getUTCFullYear()}`,
          createdBy,
        });

        if (monthsAgo === 0) {
          const teamKey = team._id.toString();
          const serviceKey = `${teamKey}:${service._id.toString()}`;
          teamSpend.set(teamKey, round2((teamSpend.get(teamKey) || 0) + amount));
          serviceSpend.set(
            serviceKey,
            round2((serviceSpend.get(serviceKey) || 0) + amount)
          );
        }
      }
    }
  }

  return { entries, teamSpend, serviceSpend };
};

/**
 * Picks a monthly limit that puts the budget in the requested status:
 *   critical -> spending is clearly above 100% of the limit
 *   warning  -> spending is around 85-90% of the limit
 *   green    -> spending is around 65-70% of the limit
 */
const limitForStatus = (spend, targetStatus) => {
  if (targetStatus === "critical") {
    return Math.max(50, Math.floor((spend * 0.82) / 10) * 10);
  }
  if (targetStatus === "warning") {
    return Math.max(50, Math.ceil((spend / 0.9) / 10) * 10);
  }
  return Math.max(50, Math.ceil((spend / 0.7) / 10) * 10);
};

const buildBudgets = ({ today, teams, services, teamSpend, serviceSpend }) => {
  const month = today.getUTCMonth() + 1;
  const year = today.getUTCFullYear();

  // One team-wide budget (service: null) for each team for the current month.
  const budgets = teams.map((team, index) => {
    const spend = teamSpend.get(team._id.toString()) || 0;
    const targetStatus = TEAM_SEEDS[index].targetStatus;

    return {
      team: team._id,
      service: null,
      monthlyLimit: limitForStatus(spend, targetStatus),
      month,
      year,
    };
  });

  // One extra service budget for Platform Engineering - EC2, so the seed has
  // a third alert while still giving every team a current-month budget.
  const platformTeam = teams[0];
  const ec2Service = services[0];
  const ec2Spend =
    serviceSpend.get(`${platformTeam._id.toString()}:${ec2Service._id.toString()}`) || 0;

  if (ec2Spend > 0) {
    budgets.push({
      team: platformTeam._id,
      service: ec2Service._id,
      monthlyLimit: limitForStatus(ec2Spend, "critical"),
      month,
      year,
    });
  }

  return budgets;
};

const seedDatabase = async () => {
  const today = new Date();

  console.log("Clearing existing Spendly collections...");
  await clearDatabase();

  // 1. Users. User.create runs the pre-save hook that hashes the password.
  const admin = await User.create({
    ...DEMO_ACCOUNTS.admin,
    role: "admin",
  });

  // 2. Teams (created by the admin).
  const teams = await Team.create(
    TEAM_SEEDS.map(({ name, description }) => ({
      name,
      description,
      createdBy: admin._id,
    }))
  );

  // 3. Services.
  const services = await Service.create(
    SERVICE_SEEDS.map(({ name, provider, category }) => ({
      name,
      provider,
      category,
    }))
  );

  // 4. Member user, linked to the first team.
  const member = await User.create({
    ...DEMO_ACCOUNTS.member,
    role: "member",
    team: teams[0]._id,
  });

  // 5. Six months of cost entries.
  const { entries, teamSpend, serviceSpend } = buildCostEntries({
    today,
    admin,
    member,
    teams,
    services,
  });
  await CostEntry.insertMany(entries);

  // 6. Current-month budgets.
  const budgets = buildBudgets({ today, teams, services, teamSpend, serviceSpend });
  await Budget.insertMany(budgets);

  // 7. Run the alert check for every current-month entry, exactly like the
  //    API does after a cost entry is created.
  const currentMonth = today.getUTCMonth();
  const currentYear = today.getUTCFullYear();
  const currentMonthEntries = entries.filter(
    (entry) =>
      entry.date.getUTCMonth() === currentMonth &&
      entry.date.getUTCFullYear() === currentYear
  );

  const createdAlerts = [];
  for (const entry of currentMonthEntries) {
    const alerts = await checkBudgetThresholds(entry);
    createdAlerts.push(...alerts);
  }

  const alertCount = await Alert.countDocuments();
  const monthLabel = `${MONTH_NAMES[currentMonth]} ${currentYear}`;

  console.log("\nSeed complete!");
  console.log("----------------------------------------");
  console.log(`Users:        2 (1 admin, 1 member)`);
  console.log(`Teams:        ${teams.length}`);
  console.log(`Services:     ${services.length} (AWS, Azure, GCP)`);
  console.log(
    `Cost entries: ${entries.length} across ${MONTHS_OF_HISTORY} months (${monthLabel} included)`
  );
  console.log(`Budgets:      ${budgets.length} for ${monthLabel}`);
  console.log(`Alerts:       ${alertCount} created by the threshold check`);
  for (const alert of createdAlerts) {
    console.log(`  - [${alert.level}] ${alert.message}`);
  }
  console.log("----------------------------------------");
  console.log("Demo credentials");
  console.log(`  Admin:  ${DEMO_ACCOUNTS.admin.email} / ${DEMO_ACCOUNTS.admin.password}`);
  console.log(`  Member: ${DEMO_ACCOUNTS.member.email} / ${DEMO_ACCOUNTS.member.password}`);
  console.log(
    "\nTip: set VITE_DEMO_EMAIL and VITE_DEMO_PASSWORD in client/.env to match the admin account for the landing page demo button."
  );
};

const run = async () => {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SEED !== "true") {
    console.error(
      "Refusing to seed with NODE_ENV=production because it clears all collections. Set ALLOW_SEED=true to override."
    );
    process.exit(1);
  }

  try {
    await connectDB();
    await seedDatabase();
  } catch (error) {
    console.error(`Seeding failed: ${error.message}`);
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  run();
}

module.exports = { DEMO_ACCOUNTS, clearDatabase, seedDatabase };
