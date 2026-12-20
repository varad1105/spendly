const mongoose = require("mongoose");

const budgetSchema = new mongoose.Schema(
  {
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: [true, "Team is required"],
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      // null means this is a TEAM-WIDE budget that covers every service.
      // We explicitly default to null (not undefined) so the field is always
      // stored, which keeps the unique index below reliable.
      default: null,
    },
    monthlyLimit: {
      type: Number,
      required: [true, "Monthly limit is required"],
      min: [0.01, "Monthly limit must be greater than 0"],
    },
    month: {
      type: Number,
      required: [true, "Month is required"],
      min: [1, "Month must be between 1 and 12"],
      max: [12, "Month must be between 1 and 12"],
    },
    year: {
      type: Number,
      required: [true, "Year is required"],
    },
  },
  { timestamps: true }
);

// One budget per team + service + month + year.
// MongoDB's unique index treats null like any other value, so a team can have
// only ONE team-wide budget (service: null) per month/year, while service
// budgets for other services of the same team/month/year remain allowed.
budgetSchema.index(
  { team: 1, service: 1, month: 1, year: 1 },
  { unique: true }
);

module.exports = mongoose.model("Budget", budgetSchema);
