const alertService = require("../services/alertService");

/**
 * GET /api/alerts            (any logged-in user)
 * GET /api/alerts?unread=true -> only unread alerts.
 * Newest first.
 */
const getAlerts = async (req, res) => {
  // req.query.unread is a boolean thanks to validate(listAlertsQuerySchema, "query").
  const alerts = await alertService.getAlerts({ unread: req.query.unread });

  res.status(200).json({
    success: true,
    count: alerts.length,
    data: alerts,
  });
};

/**
 * PATCH /api/alerts/:id/read  (any logged-in user)
 */
const markAlertAsRead = async (req, res) => {
  const alert = await alertService.markAlertAsRead(req.params.id);

  res.status(200).json({
    success: true,
    data: alert,
  });
};

module.exports = { getAlerts, markAlertAsRead };
