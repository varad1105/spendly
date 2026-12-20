// quiet: true stops dotenv from printing a startup banner to the console.
require("dotenv").config({ quiet: true });

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const teamRoutes = require("./routes/teamRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const costRoutes = require("./routes/costRoutes");
const budgetRoutes = require("./routes/budgetRoutes");
const alertRoutes = require("./routes/alertRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const errorHandler = require("./middleware/errorHandler");
const notFound = require("./middleware/notFound");

const app = express();

// Render (and most hosts) put a proxy in front of the app. Trusting it lets
// express-rate-limit see each visitor's real IP instead of the proxy's IP.
app.set("trust proxy", 1);

// --- Global middleware (runs on every request, in this order) ---

// Allows browsers from our React app (local + Vercel + CLIENT_URL) to call this API.
// CLIENT_URL can hold one URL or several, separated by commas.
const clientUrls = (process.env.CLIENT_URL || "")
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = [
  "http://localhost:5173",
  "https://spendly-sandy-seven.vercel.app",
  ...clientUrls,
];

// Vercel creates a new URL for every branch and deployment, such as
// https://spendly-git-main-varad2.vercel.app. This pattern allows those
// preview URLs for this Vercel account only.
const vercelPreviewPattern = /^https:\/\/spendly(-[a-z0-9]+)*-varad2\.vercel\.app$/;

const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (curl, Postman, Render health checks) and allowed origins.
    if (!origin || allowedOrigins.includes(origin) || vercelPreviewPattern.test(origin)) {
      return callback(null, true);
    }
    // false = no CORS headers, so the browser blocks it (instead of a 500 error).
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

// cors() already answers OPTIONS preflight requests, so no app.options("*") is needed.
// (Express 5 no longer accepts a bare "*" as a route path.)
app.use(cors(corsOptions));

// Adds common security-related HTTP headers.
app.use(helmet());

// Parses JSON request bodies into req.body. Without this, req.body is
// undefined in Express 5 and every POST/PUT/PATCH handler crashes.
app.use(express.json({ limit: "1mb" }));

// --- Routes ---

// Health check: lets us (and hosting platforms) confirm the API is alive.
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Spendly API running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/costs", costRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/dashboard", dashboardRoutes);

// --- Error handling (must come after all routes) ---

// Unknown route -> 404 AppError -> errorHandler.
app.use(notFound);

// Central error handler: turns every error into { success: false, message, errors }.
app.use(errorHandler);

// --- Start the server ---

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // Connect to MongoDB first; if it fails, connectDB exits the process.
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Spendly API listening on port ${PORT}`);
  });
};

// Only start the server when this file is run directly (npm start / npm run dev).
// When tests import `app` with Supertest, no server is started, so tests stay fast.
if (require.main === module) {
  startServer();
}

module.exports = app;