const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters long"],
      // Never send the password hash in query results unless explicitly asked
      // for with .select("+password") (we only do that during login).
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ["admin", "member"],
        message: "{VALUE} is not a valid role",
      },
      default: "member",
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
  },
  { timestamps: true }
);

/**
 * Pre-save hook: runs automatically before every .save() / .create().
 * It hashes the password ONLY when the password field is new or changed,
 * so updating a user's name does not re-hash the existing hash.
 */
userSchema.pre("save", async function () {
  if (!this.isModified("password")) {
    return;
  }

  // A "salt" is random data added before hashing so identical passwords
  // produce different hashes. 10 rounds is a good balance of cost and speed.
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

/**
 * Instance method to check a plain-text password against the stored hash.
 * Requires the document to have been loaded with .select("+password").
 * Returns true or false.
 */
userSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

/**
 * Extra safety net: even when a document is created in memory (where the
 * password field is still present), JSON.stringify / res.json will never
 * include the password hash.
 */
userSchema.set("toJSON", {
  transform: (doc, returnedObject) => {
    delete returnedObject.password;
    return returnedObject;
  },
});

module.exports = mongoose.model("User", userSchema);
