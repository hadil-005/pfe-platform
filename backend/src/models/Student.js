// =====================================================
// backend/src/models/Student.js
// Institutional record of a student (data already owned by
// the university). Not a login account: see User.js.
// =====================================================

import mongoose from "mongoose";
import { EMAIL_REGEX } from "../config/constants.js";

const studentSchema = new mongoose.Schema(
  {
    studentNumber: { type: String, required: true, unique: true, trim: true, maxlength: 30 },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String, required: true, unique: true, lowercase: true, trim: true,
      match: [EMAIL_REGEX, "Invalid email."],
    },
    formation: { type: String, required: true, trim: true, maxlength: 120 }, // e.g. Master 2
    specialty: { type: String, required: true, trim: true, maxlength: 120 },
    group: { type: String, required: true, trim: true, maxlength: 30 },
  },
  { timestamps: true }
);

export const Student = mongoose.model("Student", studentSchema);