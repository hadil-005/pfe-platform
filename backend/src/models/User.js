// =====================================================
// backend/src/models/User.js
// Login account. Linked to ONE institutional record.
// SECURITY: the role is stored server-side only. Controllers
// must never copy "role" or "status" from a request body.
// =====================================================

import mongoose from "mongoose";
import {
  ROLES, USER_STATUS, EMAIL_REGEX,
} from "../config/constants.js";

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String, required: true, unique: true, lowercase: true, trim: true,
      match: [EMAIL_REGEX, "Invalid email."],
    },
    // select:false = never returned by queries unless explicitly requested
    passwordHash: { type: String, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    status: { type: String, enum: Object.values(USER_STATUS), default: USER_STATUS.PENDING },
    displayName: { type: String, trim: true, maxlength: 100 }, // used by admin accounts (no institutional record)
    // Link to the institutional record (exactly one, depending on role)
    student: { type: mongoose.Schema.Types.ObjectId, ref: "Student" },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher" },

    // Brute-force protection (used on Day 4)
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },

    // Activation and password reset: we store only HASHES of the tokens
    activationTokenHash: { type: String, select: false, index: true },
    activationExpiresAt: { type: Date },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date },

    lastLoginAt: { type: Date },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true }
);

// An account must match its role: student -> student record, etc.
userSchema.pre("validate", function () {
  if (this.role === ROLES.STUDENT) {
    if (!this.student) this.invalidate("student", "A student account must be linked to a student record.");
    if (this.teacher) this.invalidate("teacher", "A student account cannot be linked to a teacher record.");
  } else if (this.role === ROLES.TEACHER) {
    if (!this.teacher) this.invalidate("teacher", "A teacher account must be linked to a teacher record.");
    if (this.student) this.invalidate("student", "A teacher account cannot be linked to a student record.");
  } else if (this.role === ROLES.ADMIN) {
    if (this.student || this.teacher) this.invalidate("role", "An admin account has no institutional record.");
  }
});

// One record = one account (only checked when the field is set)
userSchema.index(
  { student: 1 },
  { unique: true, partialFilterExpression: { student: { $type: "objectId" } } }
);
userSchema.index(
  { teacher: 1 },
  { unique: true, partialFilterExpression: { teacher: { $type: "objectId" } } }
);

// Safety net: even if a hash is loaded by mistake, it is removed from JSON output
userSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.passwordHash;
    delete ret.activationTokenHash;
    delete ret.passwordResetTokenHash;
    delete ret.__v;
    return ret;
  },
});

export const User = mongoose.model("User", userSchema);