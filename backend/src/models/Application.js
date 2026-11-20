// =====================================================
// backend/src/models/Application.js
// A student's application to a subject.
// A student can apply only ONCE to the same subject
// (unique index). Withdrawn applications can be reactivated.
// =====================================================

import mongoose from "mongoose";
import { APPLICATION_STATUS, RULES } from "../config/constants.js";

const { ObjectId } = mongoose.Schema.Types;

const applicationSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: "Student", required: true },
    subject: { type: ObjectId, ref: "Subject", required: true },
    academicYear: { type: String, required: true, default: RULES.CURRENT_ACADEMIC_YEAR },
    motivation: { type: String, trim: true, maxlength: 1500 },
    status: { type: String, enum: Object.values(APPLICATION_STATUS), default: APPLICATION_STATUS.PENDING },
    decidedBy: { type: ObjectId, ref: "User" },
    decidedAt: { type: Date },
    decisionComment: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

applicationSchema.index({ student: 1, subject: 1 }, { unique: true });
applicationSchema.index({ subject: 1, status: 1 });
applicationSchema.index({ student: 1, status: 1 });

export const Application = mongoose.model("Application", applicationSchema);