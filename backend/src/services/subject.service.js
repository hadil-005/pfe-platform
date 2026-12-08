// =====================================================
// backend/src/services/subject.service.js
// All subject logic. Routes stay thin and call these functions.
// Rules enforced here (and by the database):
//  - a teacher only touches HIS subjects (404 otherwise)
//  - max subjects per teacher: unique quota slot (race-safe)
//  - only draft / to-modify subjects are editable, only drafts deletable
//  - every status change goes through transitionSubject()
// =====================================================

import mongoose from "mongoose";
import { RULES, ROLES, SUBJECT_STATUS } from "../config/constants.js";
import {
  SUBJECT_TRANSITIONS, EDITABLE_STATUSES, DELETABLE_STATUSES, REQUIRE_TECHNOLOGIES_ON_SUBMIT,
} from "../config/subjectWorkflow.js";
import { Subject } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { assertTeacherOwns } from "../utils/ownership.js";
import { notifySubjectTransition } from "./notificationEvents.service.js";
// ---------- CONFIGURATION ----------
// The ONLY fields a teacher can write (everything else is decided by the server)
const EDITABLE_FIELDS = [
  "title", "domain", "description", "problem", "objectives",
  "technologies", "prerequisites", "constraints", "maxStudents",
];
const MAX_COMMENT_LENGTH = 1000;
// -----------------------------------

const teacherIdOf = (user) => user.teacher?._id ?? user.teacher;

function pickEditableFields(data) {
  const picked = {};
  for (const field of EDITABLE_FIELDS) {
    if (data[field] !== undefined) picked[field] = data[field];
  }
  if (picked.technologies) picked.technologies = [...new Set(picked.technologies)]; // no duplicates
  return picked;
}

// What a teacher receives about his own subject: an explicit whitelist
// (no internal ids, no quota slot, no database fields).
export function toTeacherSubjectView(subject) {
  const showReview = [SUBJECT_STATUS.TO_MODIFY, SUBJECT_STATUS.REFUSED].includes(subject.status);
  return {
    id: String(subject._id),
    title: subject.title,
    domain: subject.domain ?? null,
    description: subject.description,
    problem: subject.problem,
    objectives: subject.objectives,
    technologies: [...(subject.technologies || [])],
    prerequisites: subject.prerequisites ?? "",
    constraints: subject.constraints ?? "",
    maxStudents: subject.maxStudents,
    status: subject.status,
    academicYear: subject.academicYear,
    reviewComment: showReview ? subject.reviewComment ?? null : null,
    createdAt: subject.createdAt,
    updatedAt: subject.updatedAt,
    history: (subject.statusHistory || []).map((entry) => ({
      status: entry.status,
      at: entry.changedAt,
      comment: entry.comment ?? null,
    })),
  };
}

// Loads a subject and checks it belongs to this teacher (404 otherwise)
async function loadOwnSubject(user, subjectId) {
  const subject = await Subject.findById(subjectId);
  if (!subject) throw new AppError("Resource not found.", 404);
  assertTeacherOwns(user, subject.teacher);
  return subject;
}

export async function getOwnSubject(user, subjectId) {
  return loadOwnSubject(user, subjectId);
}

export async function listTeacherSubjects(user) {
  const subjects = await Subject.find({
    teacher: teacherIdOf(user),
    academicYear: RULES.CURRENT_ACADEMIC_YEAR,
  }).sort({ createdAt: 1, _id: 1 });

  // Subjects holding a slot count toward the quota (refused ones do not)
  const used = subjects.filter((subject) => subject.slot != null).length;
  return {
    items: subjects.map(toTeacherSubjectView),
    quota: {
      used,
      max: RULES.MAX_SUBJECTS_PER_TEACHER,
      minRecommended: RULES.MIN_SUBJECTS_PER_TEACHER,
      remaining: Math.max(RULES.MAX_SUBJECTS_PER_TEACHER - used, 0),
    },
  };
}

export async function createSubject(user, data, req) {
  const teacherId = teacherIdOf(user);
  const fields = pickEditableFields(data);

  // Try slot 1, then 2, then 3. A slot already taken makes the database answer
  // "duplicate key" (error 11000): we simply try the next one. Simultaneous
  // requests cannot both obtain the same slot.
  for (let slot = 1; slot <= RULES.MAX_SUBJECTS_PER_TEACHER; slot++) {
    try {
      const subject = await Subject.create({
        ...fields,
        teacher: teacherId,
        academicYear: RULES.CURRENT_ACADEMIC_YEAR,
        status: SUBJECT_STATUS.DRAFT,
        slot,
        statusHistory: [{ status: SUBJECT_STATUS.DRAFT, changedBy: user._id, changedAt: new Date() }],
      });
      await logAudit({
        req, actor: user, action: "subject.create", outcome: "success",
        resourceType: "subject", resourceId: subject._id,
      });
      return subject;
    } catch (error) {
      if (error.code === 11000) continue; // slot already used
      throw error;
    }
  }

  await logAudit({
    req, actor: user, action: "subject.create", outcome: "failure",
    details: { reason: "quota_reached" },
  });
  throw new AppError(
    `You already have the maximum of ${RULES.MAX_SUBJECTS_PER_TEACHER} subjects for this academic year.`,
    409
  );
}

export async function updateSubject(user, subjectId, patch, req) {
  const subject = await loadOwnSubject(user, subjectId);
  if (!EDITABLE_STATUSES.includes(subject.status)) {
    throw new AppError("Only a draft or a subject to modify can be edited.", 409);
  }

  const fields = pickEditableFields(patch);

  // The expected status is part of the filter: if it changed in the meantime
  // (for example the teacher submitted in another tab), nothing is modified.
  const updated = await Subject.findOneAndUpdate(
    {
      _id: subject._id,
      teacher: subject.teacher,
      status: mongoose.trusted({ $in: EDITABLE_STATUSES }), // trusted(): our own operator
    },
    { $set: fields },
    { new: true, runValidators: true }
  );
  if (!updated) throw new AppError("The subject was modified in the meantime. Reload and try again.", 409);

  await logAudit({
    req, actor: user, action: "subject.update", outcome: "success",
    resourceType: "subject", resourceId: subject._id,
    details: { fields: Object.keys(fields).join(",") },
  });
  return updated;
}

export async function deleteSubject(user, subjectId, req) {
  const subject = await loadOwnSubject(user, subjectId);
  if (!DELETABLE_STATUSES.includes(subject.status)) {
    throw new AppError("Only a draft can be deleted.", 409);
  }

  const deleted = await Subject.findOneAndDelete({
    _id: subject._id,
    teacher: subject.teacher,
    status: SUBJECT_STATUS.DRAFT,
  });
  if (!deleted) throw new AppError("The subject was modified in the meantime. Reload and try again.", 409);

  await logAudit({
    req, actor: user, action: "subject.delete", outcome: "success",
    resourceType: "subject", resourceId: subject._id,
  });
}

// THE function that changes a subject's status (teacher today, admin on Day 10).
export async function transitionSubject(actor, subjectId, action, { comment } = {}, req) {
  const rule = SUBJECT_TRANSITIONS[action];
  if (!rule) throw new AppError("Unknown action.", 400);
  if (!rule.roles.includes(actor.role)) {
    throw new AppError("You do not have permission to perform this action.", 403);
  }

  const subject = await Subject.findById(subjectId);
  if (!subject) throw new AppError("Resource not found.", 404);
  if (actor.role === ROLES.TEACHER) assertTeacherOwns(actor, subject.teacher);

  // Workflow check: no skipped step, no repeated step
  if (!rule.from.includes(subject.status)) {
    await logAudit({
      req, actor, action: `subject.${action}`, outcome: "failure",
      resourceType: "subject", resourceId: subject._id,
      details: { reason: "invalid_state", from: subject.status },
    });
    throw new AppError(
      `This action is not allowed on a subject with the status "${subject.status}".`,
      409
    );
  }

  const cleanComment = typeof comment === "string" ? comment.trim() : "";
  if (cleanComment.length > MAX_COMMENT_LENGTH) throw new AppError("Comment too long.", 400);
  if (rule.requiresComment && cleanComment.length === 0) {
    throw new AppError("A comment is required for this action.", 400);
  }
  if (action === "submit" && REQUIRE_TECHNOLOGIES_ON_SUBMIT && subject.technologies.length === 0) {
    throw new AppError("Add at least one technology or tool before submitting.", 400);
  }

  // Build the update
  const now = new Date();
  const set = { status: rule.to };
  const unset = {};
  if (rule.clearsReview) Object.assign(unset, { reviewComment: 1, reviewedBy: 1, reviewedAt: 1 });
  if (rule.recordsReview) {
    set.reviewedBy = actor._id;
    set.reviewedAt = now;
    if (cleanComment) set.reviewComment = cleanComment;
    else unset.reviewComment = 1;
  }
  if (rule.releasesSlot) unset.slot = 1;

  const update = {
    $set: set,
    $push: {
      statusHistory: {
        status: rule.to,
        changedBy: actor._id,
        changedAt: now,
        ...(cleanComment ? { comment: cleanComment } : {}),
      },
    },
  };
  if (Object.keys(unset).length > 0) update.$unset = unset;

  // ONE atomic operation, only if the status is STILL one of the allowed ones
  const updated = await Subject.findOneAndUpdate(
    { _id: subject._id, status: mongoose.trusted({ $in: rule.from }) },
    update,
    { new: true }
  );
  if (!updated) throw new AppError("The subject was modified in the meantime. Reload and try again.", 409);

  await logAudit({
    req, actor, action: `subject.${action}`, outcome: "success",
    resourceType: "subject", resourceId: subject._id,
    details: { from: subject.status, to: rule.to },
  });
  await notifySubjectTransition({ action, subject: updated });
  return updated;
}