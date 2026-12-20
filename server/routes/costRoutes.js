const express = require("express");

const {
  getCosts,
  getCostById,
  createCost,
  updateCost,
  deleteCost,
} = require("../controllers/costController");
const { protect } = require("../middleware/auth");
const validate = require("../middleware/validate");
const validateObjectId = require("../middleware/validateObjectId");
const {
  createCostSchema,
  updateCostSchema,
  listCostsQuerySchema,
} = require("../validators/costValidator");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Every cost route requires a logged-in user (members and admins alike).
// Ownership rules for PUT/DELETE are enforced in costService.

router
  .route("/")
  .get(protect, validate(listCostsQuerySchema, "query"), asyncHandler(getCosts))
  .post(protect, validate(createCostSchema), asyncHandler(createCost));

router
  .route("/:id")
  .get(protect, validateObjectId(), asyncHandler(getCostById))
  .put(
    protect,
    validateObjectId(),
    validate(updateCostSchema),
    asyncHandler(updateCost)
  )
  .delete(protect, validateObjectId(), asyncHandler(deleteCost));

module.exports = router;
