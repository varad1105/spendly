const mongoose = require("mongoose");

const { SUPPORTED_CURRENCIES, convertToUsd } = require("../utils/currency");

const costEntrySchema = new mongoose.Schema(
  {
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: [true, "Team is required"],
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: [true, "Service is required"],
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0.01, "Amount must be at least 0.01"],
    },
    currency: {
      type: String,
      enum: {
        values: SUPPORTED_CURRENCIES,
        message: "{VALUE} is not a supported currency",
      },
      default: "USD",
      uppercase: true,
      trim: true,
    },
    // USD equivalent of `amount`, kept in sync on every save so budgets and
    // dashboard aggregations never mix currencies.
    amountUsd: {
      type: Number,
      min: [0, "USD amount cannot be negative"],
    },
    date: {
      type: Date,
      required: [true, "Date is required"],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, "Notes cannot exceed 300 characters"],
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

// Keep amountUsd in sync with amount + currency on every save, regardless of
// whether the caller came through the API service or used the model directly.
costEntrySchema.pre("save", function () {
  const converted = convertToUsd(this.amount, this.currency);
  if (converted !== null) {
    this.amountUsd = converted;
  }
});

// These indexes speed up the most common reads: "costs for this team/service
// between two dates, newest first".
costEntrySchema.index({ team: 1, date: -1 });
costEntrySchema.index({ service: 1, date: -1 });

module.exports = mongoose.model("CostEntry", costEntrySchema);
