const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema(
  {
    budget: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Budget",
      required: [true, "Budget is required"],
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: [true, "Team is required"],
    },
    level: {
      type: String,
      enum: {
        values: ["warning", "critical"],
        message: "{VALUE} is not a valid alert level",
      },
      required: [true, "Alert level is required"],
    },
    message: {
      type: String,
      required: [true, "Alert message is required"],
      trim: true,
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// A budget can raise each alert level at most once per month/year.
// Even if our application logic runs twice (or two requests race), the
// database itself refuses a duplicate warning or critical alert.
alertSchema.index(
  { budget: 1, level: 1, month: 1, year: 1 },
  { unique: true }
);

module.exports = mongoose.model("Alert", alertSchema);
