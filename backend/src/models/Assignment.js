// =====================================================
// backend/src/models/Assignment.js
// A student officially assigned to a subject.
// DATABASE GUARANTEES:
//  - a student has at most ONE active assignment per year
//  - an application produces at most ONE active assignment
// The subject capacity (maxStudents) is enforced on Day 14.
// =====================================================

import mongoose from "mongoose";
import { ASSIGNMENT_STATUS, RULES } from "../config/constants.js";

const { ObjectId } = mongoose.Schema.Types;

const assignmentSchema = new mongoose.Schema(
  {
    student: { type: ObjectId, ref: "Student", required: true },
    subject: { type: ObjectId, ref: "Subject", required: true },
    teacher: { type: ObjectId, ref: "Teacher", required: true }, // the supervisor
    application: { type: ObjectId, ref: "Application", required: true },
    academicYear: { type: String, required: true, default: RULES.CURRENT_ACADEMIC_YEAR },
    status: { type: String, enum: Object.values(ASSIGNMENT_STATUS), default: ASSIGNMENT_STATUS.ACTIVE },
    assignedBy: { type: ObjectId, ref: "User", required: true },
    assignedAt: { type: Date, default: Date.now },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

// "Partial" unique indexes: the rule only applies to ACTIVE assignments,
// so a cancelled assignment does not block a new one.
const onlyActive = { partialFilterExpression: { status: ASSIGNMENT_STATUS.ACTIVE } };
assignmentSchema.index({ student: 1, academicYear: 1 }, { unique: true, ...onlyActive });
assignmentSchema.index({ application: 1 }, { unique: true, ...onlyActive });
assignmentSchema.index({ subject: 1, status: 1 });
assignmentSchema.index({ teacher: 1, status: 1 });

export const Assignment = mongoose.model("Assignment", assignmentSchema);