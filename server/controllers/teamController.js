const teamService = require("../services/teamService");

/**
 * GET /api/teams  (any logged-in user)
 */
const getTeams = async (req, res) => {
  const teams = await teamService.getTeams();

  res.status(200).json({
    success: true,
    count: teams.length,
    data: teams,
  });
};

/**
 * GET /api/teams/:id  (any logged-in user)
 */
const getTeamById = async (req, res) => {
  const team = await teamService.getTeamById(req.params.id);

  res.status(200).json({
    success: true,
    data: team,
  });
};

/**
 * POST /api/teams  (admin only)
 */
const createTeam = async (req, res) => {
  // req.user is set by the protect middleware.
  const team = await teamService.createTeam(req.body, req.user._id);

  res.status(201).json({
    success: true,
    data: team,
  });
};

/**
 * PUT /api/teams/:id  (admin only)
 */
const updateTeam = async (req, res) => {
  const team = await teamService.updateTeam(req.params.id, req.body);

  res.status(200).json({
    success: true,
    data: team,
  });
};

/**
 * DELETE /api/teams/:id  (admin only)
 */
const deleteTeam = async (req, res) => {
  const team = await teamService.deleteTeam(req.params.id);

  res.status(200).json({
    success: true,
    message: "Team deleted successfully",
    data: team,
  });
};

module.exports = {
  getTeams,
  getTeamById,
  createTeam,
  updateTeam,
  deleteTeam,
};
