// =====================================================
// backend/src/models/Teacher.js
// Institutional record of a teacher.
// =====================================================

import mongoose from "mongoose";
import { EMAIL_REGEX } from "../config/constants.js";

const teacherSchema = new mongoose.Schema(
  {
    teacherNumber: { type: String, required: true, unique: true, trim: true, maxlength: 30 },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String, required: true, unique: true, lowercase: true, trim: true,
      match: [EMAIL_REGEX, "Invalid email."],
    },
    department: { type: String, required: true, trim: true, maxlength: 120 },
    grade: { type: String, trim: true, maxlength: 60 },
    // Jury eligibility (used when scheduling defenses, Day 22)
    canBeJuryMember: { type: Boolean, default: true },
    canBeJuryPresident: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Teacher = mongoose.model("Teacher", teacherSchema);