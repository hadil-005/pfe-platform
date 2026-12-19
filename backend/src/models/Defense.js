// =====================================================
// backend/src/models/Defense.js
// A scheduled defense. The database itself refuses:
//  - two defenses in the same room at the same date+slot
//  - a teacher in two juries at the same date+slot
//  - a supervisor with two defenses at the same date+slot
//  - a student with two active defenses
// Rules mixing several collections (e.g. supervisor also in
// another jury) are checked in the service on Day 22.
// =====================================================

import mongoose from "mongoose";
import { DEFENSE_STATUS, JURY_ROLE, RULES } from "../config/constants.js";

const { ObjectId } = mongoose.Schema.Types;

const jurySchema = new mongoose.Schema(
  {
    teacher: { type: ObjectId, ref: "Teacher", required: true },
    role: { type: String, enum: Object.values(JURY_ROLE), required: true },
  },
  { _id: false }
);

// Jury rules: exactly 3 members, all different, exactly 1 president
function isValidJury(jury) {
  if (!Array.isArray(jury) || jury.length !== RULES.JURY_SIZE) return false;
  const distinct = new Set(jury.map((member) => String(member.teacher)));
  if (distinct.size !== jury.length) return false;
  const presidents = jury.filter((member) => member.role === JURY_ROLE.PRESIDENT);
  return presidents.length === 1;
}

const defenseSchema = new mongoose.Schema(
  {
    assignment: { type: ObjectId, ref: "Assignment", required: true },
    student: { type: ObjectId, ref: "Student", required: true },
    subject: { type: ObjectId, ref: "Subject", required: true },
    supervisor: { type: ObjectId, ref: "Teacher", required: true },

    // The service must store the date normalised to midnight UTC (Day 22)
    date: { type: Date, required: true },
    timeSlot: { type: ObjectId, ref: "TimeSlot", required: true },
    room: { type: ObjectId, ref: "Room", required: true },

    jury: {
      type: [jurySchema],
      validate: {
        validator: isValidJury,
        message: `The jury must have ${RULES.JURY_SIZE} different teachers and exactly one president.`,
      },
    },

    adminNotes: { type: String, trim: true, maxlength: 1000 },
    status: { type: String, enum: Object.values(DEFENSE_STATUS), default: DEFENSE_STATUS.SCHEDULED },
    // "active" is false once cancelled; the unique indexes below only watch active defenses.
    // Always modify defenses with .save() so this flag stays in sync.
    active: { type: Boolean, default: true },
    createdBy: { type: ObjectId, ref: "User", required: true },
      // ----- Life of the defense after it took place (Day 24) -----
    completedAt: { type: Date },
    completedBy: { type: ObjectId, ref: "User" },
    reportDocument: { type: ObjectId, ref: "Document" },  // the defense report (a document)
    reportVersion: { type: Number },                      // its current version
    reportDepositedAt: { type: Date },
    archivedAt: { type: Date },                           // set = the dossier is archived (read-only)
    archivedBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true }
);

defenseSchema.pre("validate", function () {
  this.active = this.status !== DEFENSE_STATUS.CANCELLED;
});

const onlyActive = { partialFilterExpression: { active: true } };
defenseSchema.index({ room: 1, date: 1, timeSlot: 1 }, { unique: true, ...onlyActive });
defenseSchema.index({ date: 1, timeSlot: 1, "jury.teacher": 1 }, { unique: true, ...onlyActive });
defenseSchema.index({ date: 1, timeSlot: 1, supervisor: 1 }, { unique: true, ...onlyActive });
defenseSchema.index({ student: 1 }, { unique: true, ...onlyActive });
defenseSchema.index({ assignment: 1 });

export const Defense = mongoose.model("Defense", defenseSchema);