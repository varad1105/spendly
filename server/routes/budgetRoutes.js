const express = require("express");

const {
  getBudgets,
  getBudgetStatus,
  getBudgetById,
  createBudget,
  updateBudget,
  deleteBudget,
} = require("../controllers/budgetController");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/authorize");
const validate = require("../middleware/validate");
const validateObjectId = require("../middleware/validateObjectId");
const {
  createBudgetSchema,
  updateBudgetSchema,
} = require("../validators/budgetValidator");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Reads: any logged-in user. Writes: admin only.
router
  .route("/")
  .get(protect, asyncHandler(getBudgets))
  .post(
    protect,
    authorize("admin"),
    validate(createBudgetSchema),
    asyncHandler(createBudget)
  );

// IMPORTANT: "/status" must be registered BEFORE "/:id", otherwise Express
// would match "status" as an :id value and validateObjectId would return 400.
router.get("/status", protect, asyncHandler(getBudgetStatus));

router
  .route("/:id")
  .get(protect, validateObjectId(), asyncHandler(getBudgetById))
  .put(
    protect,
    authorize("admin"),
    validateObjectId(),
    validate(updateBudgetSchema),
    asyncHandler(updateBudget)
  )
  .delete(
    protect,
    authorize("admin"),
    validateObjectId(),
    asyncHandler(deleteBudget)
  );

module.exports = router;
