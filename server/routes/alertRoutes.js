const express = require("express");

const { getAlerts, markAlertAsRead } = require("../controllers/alertController");
const { protect } = require("../middleware/auth");
const validate = require("../middleware/validate");
const validateObjectId = require("../middleware/validateObjectId");
const { listAlertsQuerySchema } = require("../validators/alertValidator");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Any logged-in user can view alerts and mark them as read.

// GET /api/alerts  (optional ?unread=true)
router.get(
  "/",
  protect,
  validate(listAlertsQuerySchema, "query"),
  asyncHandler(getAlerts)
);

// PATCH /api/alerts/:id/read
router.patch("/:id/read", protect, validateObjectId(), asyncHandler(markAlertAsRead));

module.exports = router;
