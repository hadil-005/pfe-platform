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
    // Quota slot (1..MAX_APPLICATIONS_PER_STUDENT) held while the application is active
// (pending or accepted). Unique per student and year (see the index below), so the
// DATABASE refuses a 6th application, even for simultaneous requests.
// Removed when the application is withdrawn or refused.
slot: { type: Number, min: 1, max: RULES.MAX_APPLICATIONS_PER_STUDENT },
  },
  { timestamps: true }
);

applicationSchema.index({ student: 1, subject: 1 }, { unique: true });
applicationSchema.index({ subject: 1, status: 1 });
applicationSchema.index({ student: 1, status: 1 });
// Partial unique index: only applications that hold a slot are concerned
applicationSchema.index(
  { student: 1, academicYear: 1, slot: 1 },
  { unique: true, partialFilterExpression: { slot: { $type: "number" } } }
);

export const Application = mongoose.model("Application", applicationSchema);