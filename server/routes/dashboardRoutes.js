const express = require("express");

const {
  getSummary,
  getByService,
  getByTeam,
  getTrend,
  getBudgetStatus,
} = require("../controllers/dashboardController");
const { protect } = require("../middleware/auth");
const validate = require("../middleware/validate");
const {
  dateRangeQuerySchema,
  trendQuerySchema,
} = require("../validators/dashboardValidator");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Every dashboard route requires a logged-in user.
router.use(protect);

router.get("/summary", asyncHandler(getSummary));
router.get(
  "/by-service",
  validate(dateRangeQuerySchema, "query"),
  asyncHandler(getByService)
);
router.get(
  "/by-team",
  validate(dateRangeQuerySchema, "query"),
  asyncHandler(getByTeam)
);
router.get("/trend", validate(trendQuerySchema, "query"), asyncHandler(getTrend));
router.get("/budget-status", asyncHandler(getBudgetStatus));

module.exports = router;
