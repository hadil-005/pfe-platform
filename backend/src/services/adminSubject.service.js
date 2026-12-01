// =====================================================
// backend/src/services/adminSubject.service.js
// What the administrator SEES about subjects. The decisions themselves
// (start review, validate, refuse...) go through transitionSubject()
// in subject.service.js (the single workflow table).
// =====================================================

import mongoose from "mongoose";
import { RULES, SUBJECT_STATUS } from "../config/constants.js";
import { ADMIN_VISIBLE_STATUSES } from "../config/subjectWorkflow.js";
import { Subject } from "../models/index.js";
import { AppError } from "../utils/AppError.js";

// ---------- CONFIGURATION ----------
const TEACHER_FIELDS = "firstName lastName email department teacherNumber";
const QUEUE_STATUSES = [SUBJECT_STATUS.SUBMITTED, SUBJECT_STATUS.UNDER_REVIEW];
// -----------------------------------

const fullName = (teacher) => (teacher ? `${teacher.firstName} ${teacher.lastName}` : null);

// One line of the list (explicit whitelist of fields)
export function toAdminListItem(subject) {
  return {
    id: String(subject._id),
    title: subject.title,
    status: subject.status,
    teacherName: fullName(subject.teacher),
    technologies: [...(subject.technologies || [])],
    maxStudents: subject.maxStudents,
    updatedAt: subject.updatedAt,
  };
}

// The complete page of one subject
export function toAdminSubjectView(subject) {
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
    reviewComment: subject.reviewComment ?? null,
    reviewedAt: subject.reviewedAt ?? null,
    createdAt: subject.createdAt,
    updatedAt: subject.updatedAt,
    teacher: subject.teacher
      ? {
          name: fullName(subject.teacher),
          email: subject.teacher.email,
          department: subject.teacher.department ?? null,
        }
      : null,
    history: (subject.statusHistory || []).map((entry) => ({
      status: entry.status,
      at: entry.changedAt,
      comment: entry.comment ?? null,
      by: entry.changedBy?.email
        ? { email: entry.changedBy.email, role: entry.changedBy.role }
        : null,
    })),
  };
}

export async function listSubjectsForAdmin({ status, page, limit }) {
  const statuses = status ?? ADMIN_VISIBLE_STATUSES;
  const year = RULES.CURRENT_ACADEMIC_YEAR;

  // trusted(): our own "$in" operator must pass the anti-injection filter (Day 2)
  const filter = { academicYear: year, status: mongoose.trusted({ $in: statuses }) };

  // The review queue is first-come first-served (oldest first); the rest newest first
  const isQueue = statuses.every((value) => QUEUE_STATUSES.includes(value));
  const sort = isQueue ? { updatedAt: 1, _id: 1 } : { updatedAt: -1, _id: 1 };

  const [subjects, total, grouped] = await Promise.all([
    Subject.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("teacher", TEACHER_FIELDS),
    Subject.countDocuments(filter),
    Subject.aggregate([
      { $match: { academicYear: year, status: { $in: ADMIN_VISIBLE_STATUSES } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  // Number of subjects per status (for the tabs), drafts excluded
  const counts = Object.fromEntries(ADMIN_VISIBLE_STATUSES.map((value) => [value, 0]));
  for (const { _id, count } of grouped) counts[_id] = count;
  counts.all = grouped.reduce((sum, { count }) => sum + count, 0);

  return {
    items: subjects.map(toAdminListItem),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts,
  };
}

export async function getSubjectForAdmin(subjectId) {
  const subject = await Subject.findById(subjectId)
    .populate("teacher", TEACHER_FIELDS)
    .populate("statusHistory.changedBy", "email role");

  // A draft is private to its teacher: it "does not exist" for the administrator
  if (!subject || subject.status === SUBJECT_STATUS.DRAFT) {
    throw new AppError("Resource not found.", 404);
  }
  return subject;
}