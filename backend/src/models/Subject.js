
// =====================================================
// backend/src/models/Subject.js
// A PFE subject proposed by a teacher.
// The "max 3 subjects per teacher" rule is enforced
// through quota slots and the service logic.
// =====================================================

import mongoose from "mongoose";
import { SUBJECT_STATUS, RULES, SUBJECT_DOMAINS } from "../config/constants.js";

const { ObjectId } = mongoose.Schema.Types;

// Every status change is recorded (traceability of decisions)
const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(SUBJECT_STATUS),
      required: true,
    },
    changedBy: { type: ObjectId, ref: "User", required: true },
    changedAt: { type: Date, default: Date.now },
    comment: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: false }
);

const subjectSchema = new mongoose.Schema(
  {
    teacher: { type: ObjectId, ref: "Teacher", required: true },

    academicYear: {
      type: String,
      required: true,
      default: RULES.CURRENT_ACADEMIC_YEAR,
    },

    title: { type: String, required: true, trim: true, maxlength: 200 },
     domain: { type: String, enum: SUBJECT_DOMAINS, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    problem: { type: String, required: true, trim: true, maxlength: 2000 },
    objectives: { type: String, required: true, trim: true, maxlength: 3000 },

    technologies: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      validate: {
        validator: (arr) => arr.length <= 20,
        message: "Too many technologies (max 20).",
      },
    },

    prerequisites: { type: String, trim: true, maxlength: 1000 },
    constraints: { type: String, trim: true, maxlength: 1000 },

    maxStudents: {
      type: Number,
      default: 1,
      min: 1,
      max: RULES.MAX_STUDENTS_PER_SUBJECT,
      validate: {
        validator: Number.isInteger,
        message: "maxStudents must be an integer.",
      },
    },

    status: {
      type: String,
      enum: Object.values(SUBJECT_STATUS),
      default: SUBJECT_STATUS.DRAFT,
    },

    reviewComment: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    reviewedBy: { type: ObjectId, ref: "User" },
    reviewedAt: { type: Date },

    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },

    // Quota slot (1..MAX_SUBJECTS_PER_TEACHER) held by this subject.
    // Unique per teacher and year (see the index below), so the
    // DATABASE refuses a 4th subject, even for simultaneous requests.
    // The slot is released (removed) when the subject is refused.
    slot: {
      type: Number,
      min: 1,
      max: RULES.MAX_SUBJECTS_PER_TEACHER,
    },
  },
  { timestamps: true }
);

// Existing indexes
subjectSchema.index({ teacher: 1, academicYear: 1 });
subjectSchema.index({ status: 1, academicYear: 1 });

// Full-text search for the student catalogue (Day 11)
subjectSchema.index({
  title: "text",
  description: "text",
  technologies: "text",
});

// Partial unique index: only subjects that hold a slot are concerned.
// Prevents duplicate quota slots for the same teacher and academic year.
subjectSchema.index(
  { teacher: 1, academicYear: 1, slot: 1 },
  {
    unique: true,
    partialFilterExpression: {
      slot: { $type: "number" },
    },
  }
);

export const Subject = mongoose.model("Subject", subjectSchema);
