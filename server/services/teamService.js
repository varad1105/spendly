const Team = require("../models/Team");
const CostEntry = require("../models/CostEntry");
const Budget = require("../models/Budget");
const AppError = require("../utils/AppError");

// Fields of the creator that are safe and useful to show with a team.
const CREATOR_FIELDS = "name email role";

/**
 * Returns all teams, sorted alphabetically, with creator info attached.
 */
const getTeams = async () => {
  return Team.find().populate("createdBy", CREATOR_FIELDS).sort({ name: 1 });
};

/**
 * Returns one team by id, or throws 404 if it does not exist.
 */
const getTeamById = async (id) => {
  const team = await Team.findById(id).populate("createdBy", CREATOR_FIELDS);

  if (!team) {
    throw new AppError("Team not found", 404);
  }

  return team;
};

/**
 * Creates a team. createdBy always comes from the authenticated admin,
 * never from the request body.
 */
const createTeam = async (data, userId) => {
  const existingTeam = await Team.findOne({ name: data.name });

  if (existingTeam) {
    throw new AppError(`A team named "${data.name}" already exists`, 409);
  }

  const team = await Team.create({
    name: data.name,
    description: data.description,
    createdBy: userId,
  });

  // Load the creator info so the response has the same shape as GET requests.
  await team.populate("createdBy", CREATOR_FIELDS);

  return team;
};

/**
 * Updates a team's name and/or description.
 */
const updateTeam = async (id, data) => {
  const team = await Team.findById(id);

  if (!team) {
    throw new AppError("Team not found", 404);
  }

  // Only check for a name clash if the name is actually being changed.
  if (data.name !== undefined && data.name !== team.name) {
    // _id: { $ne: team._id } excludes the team being updated from the check.
    const duplicate = await Team.findOne({
      name: data.name,
      _id: { $ne: team._id },
    });

    if (duplicate) {
      throw new AppError(`A team named "${data.name}" already exists`, 409);
    }

    team.name = data.name;
  }

  // "!==" undefined (not ||) so an empty string description can be saved.
  if (data.description !== undefined) {
    team.description = data.description;
  }

  // .save() runs schema validators and the pre-save hooks.
  await team.save();
  await team.populate("createdBy", CREATOR_FIELDS);

  return team;
};

/**
 * Deletes a team, unless cost entries still reference it.
 */
const deleteTeam = async (id) => {
  const team = await Team.findById(id);

  if (!team) {
    throw new AppError("Team not found", 404);
  }

  // Block deletion while cost entries or budgets still point at this team,
  // otherwise those documents would reference a team that no longer exists.
  const isInUse = await CostEntry.exists({ team: team._id });

  if (isInUse) {
    throw new AppError(
      "Cannot delete this team because cost entries still reference it",
      409
    );
  }

  const hasBudgets = await Budget.exists({ team: team._id });

  if (hasBudgets) {
    throw new AppError(
      "Cannot delete this team because budgets still reference it",
      409
    );
  }

  await team.deleteOne();

  return team;
};

module.exports = {
  getTeams,
  getTeamById,
  createTeam,
  updateTeam,
  deleteTeam,
};
