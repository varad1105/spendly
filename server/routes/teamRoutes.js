const express = require("express");

const {
  getTeams,
  getTeamById,
  createTeam,
  updateTeam,
  deleteTeam,
} = require("../controllers/teamController");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/authorize");
const validate = require("../middleware/validate");
const validateObjectId = require("../middleware/validateObjectId");
const { createTeamSchema, updateTeamSchema } = require("../validators/teamValidator");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Every team route requires a logged-in user.
// Writes additionally require the admin role.

router
  .route("/")
  .get(protect, asyncHandler(getTeams))
  .post(protect, authorize("admin"), validate(createTeamSchema), asyncHandler(createTeam));

router
  .route("/:id")
  .get(protect, validateObjectId(), asyncHandler(getTeamById))
  .put(
    protect,
    authorize("admin"),
    validateObjectId(),
    validate(updateTeamSchema),
    asyncHandler(updateTeam)
  )
  .delete(protect, authorize("admin"), validateObjectId(), asyncHandler(deleteTeam));

module.exports = router;
