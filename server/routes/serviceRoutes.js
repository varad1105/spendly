const express = require("express");

const {
  getServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
} = require("../controllers/serviceController");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/authorize");
const validate = require("../middleware/validate");
const validateObjectId = require("../middleware/validateObjectId");
const {
  createServiceSchema,
  updateServiceSchema,
} = require("../validators/serviceValidator");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

// Every service route requires a logged-in user.
// Writes additionally require the admin role.

router
  .route("/")
  .get(protect, asyncHandler(getServices))
  .post(protect, authorize("admin"), validate(createServiceSchema), asyncHandler(createService));

router
  .route("/:id")
  .get(protect, validateObjectId(), asyncHandler(getServiceById))
  .put(
    protect,
    authorize("admin"),
    validateObjectId(),
    validate(updateServiceSchema),
    asyncHandler(updateService)
  )
  .delete(protect, authorize("admin"), validateObjectId(), asyncHandler(deleteService));

module.exports = router;
