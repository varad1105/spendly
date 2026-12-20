const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Service name is required"],
      trim: true,
    },
    provider: {
      type: String,
      enum: {
        values: ["AWS", "Azure", "GCP", "Other"],
        message: "{VALUE} is not a supported provider",
      },
      default: "Other",
    },
    category: {
      type: String,
      enum: {
        values: ["compute", "storage", "database", "network", "other"],
        message: "{VALUE} is not a supported category",
      },
      default: "other",
    },
  },
  { timestamps: true }
);

// The same service name can exist on different providers (e.g. "PostgreSQL"
// on both AWS and Azure), but not twice on the same provider.
serviceSchema.index({ name: 1, provider: 1 }, { unique: true });

module.exports = mongoose.model("Service", serviceSchema);
