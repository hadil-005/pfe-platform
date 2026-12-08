// =====================================================
// backend/src/services/adminDossier.service.js
// The administrator's tracking table: one line per assigned student, the
// state of the 3 documents, WHICH one is missing, and the reminder.
// =====================================================

import mongoose from "mongoose";
import { RULES, ASSIGNMENT_STATUS, DOCUMENT_TYPE } from "../config/constants.js";
import { REQUIRED_DOCUMENT_TYPES } from "../config/documents.js";
import { Assignment, DocumentFile, Defense, Teacher, Notification } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { normalizeText } from "../utils/text.js";
import { DOCUMENT_LABELS_FR } from "./notificationEvents.service.js";
import {
  createNotifications, findStudentUserIds, findTeacherUserIds,
} from "./notification.service.js";

// ---------- CONFIGURATION ----------
const YEAR = RULES.CURRENT_ACADEMIC_YEAR;
const REMINDER_COOLDOWN_HOURS = 24; // one reminder per dossier and person per day
const REMINDER_TYPE = "document_reminder";
// -----------------------------------

const byText = (a, b) => a.localeCompare(b, "fr", { sensitivity: "base" });

export async function listDossiers({ q, teacher, status, missing, page, limit }) {
  const [assignments, teachers] = await Promise.all([
    Assignment.find({ academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE, ...(teacher ? { teacher } : {}) })
      .populate("student", "firstName lastName studentNumber formation specialty group")
      .populate("subject", "title")
      .populate("teacher", "firstName lastName")
      .lean(),
    Teacher.find().select("firstName lastName").lean(),
  ]);

  const assignmentIds = assignments.map((item) => item._id);
  // trusted(): our own "$in" operator must pass the anti-injection filter (Day 2)
  const [documents, defenses] = await Promise.all([
    DocumentFile.find({ assignment: mongoose.trusted({ $in: assignmentIds }) })
      .select("assignment type currentVersion updatedAt").lean(),
    Defense.find({ assignment: mongoose.trusted({ $in: assignmentIds }), active: true })
      .select("assignment").lean(),
  ]);

  const documentsByAssignment = new Map();
  for (const document of documents) {
    const key = String(document.assignment);
    if (!documentsByAssignment.has(key)) documentsByAssignment.set(key, new Map());
    documentsByAssignment.get(key).set(document.type, document);
  }
  const scheduled = new Set(defenses.map((defense) => String(defense.assignment)));

  let rows = assignments.map((assignment) => {
    const own = documentsByAssignment.get(String(assignment._id)) ?? new Map();
    const cells = {};
    for (const type of REQUIRED_DOCUMENT_TYPES) {
      const document = own.get(type);
      cells[type] = document
        ? { present: true, id: String(document._id), currentVersion: document.currentVersion, updatedAt: document.updatedAt }
        : { present: false, id: null, currentVersion: null, updatedAt: null };
    }
    const missingTypes = REQUIRED_DOCUMENT_TYPES.filter((type) => !cells[type].present);
    const dates = Object.values(cells).filter((cell) => cell.present).map((cell) => new Date(cell.updatedAt));

    return {
      assignmentId: String(assignment._id),
      student: assignment.student
        ? {
            name: `${assignment.student.lastName} ${assignment.student.firstName}`,
            studentNumber: assignment.student.studentNumber,
            formation: assignment.student.formation,
            specialty: assignment.student.specialty,
            group: assignment.student.group,
          }
        : null,
      subject: assignment.subject?.title ?? null,
      supervisor: assignment.teacher ? `${assignment.teacher.firstName} ${assignment.teacher.lastName}` : null,
      documents: cells,
      missing: missingTypes,
      complete: missingTypes.length === 0,
      scheduled: scheduled.has(String(assignment._id)),
      lastActivityAt: dates.length > 0 ? new Date(Math.max(...dates)) : null,
    };
  });

  // Search: every word must match the student, the subject or the supervisor
  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    rows = rows.filter((row) => {
      const haystack = normalizeText(
        [row.student?.name, row.student?.studentNumber, row.subject, row.supervisor].join(" ")
      );
      return words.every((word) => haystack.includes(word));
    });
  }

  // Counters are computed BEFORE the status and "missing" filters (they feed the tabs)
  const summary = {
    total: rows.length,
    complete: rows.filter((row) => row.complete).length,
    incomplete: rows.filter((row) => !row.complete).length,
  };

  if (status === "complete") rows = rows.filter((row) => row.complete);
  if (status === "incomplete") rows = rows.filter((row) => !row.complete);
  if (missing) rows = rows.filter((row) => row.missing.includes(missing));

  // Incomplete dossiers first, then alphabetical
  rows.sort((a, b) => {
    if (a.complete !== b.complete) return a.complete ? 1 : -1;
    return byText(a.student?.name ?? "", b.student?.name ?? "");
  });

  return {
    items: rows.slice((page - 1) * limit, page * limit),
    page,
    limit,
    total: rows.length,
    pages: Math.max(1, Math.ceil(rows.length / limit)),
    summary,
    options: {
      teachers: teachers
        .map((item) => ({ id: String(item._id), name: `${item.firstName} ${item.lastName}` }))
        .sort((a, b) => byText(a.name, b.name)),
    },
  };
}

// Reminds the person who must deposit the next document:
//  - the authorization is missing  -> the supervisor
//  - otherwise (student documents) -> the student
// (the student cannot deposit anything before the authorization, so he is never reminded first)
export async function sendDossierReminder({ admin, assignmentId, req }) {
  const assignment = await Assignment.findOne({
    _id: assignmentId, academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE,
  }).populate("student", "firstName lastName").lean();
  if (!assignment) throw new AppError("Resource not found.", 404);

  const present = await DocumentFile.distinct("type", { assignment: assignment._id });
  const missing = REQUIRED_DOCUMENT_TYPES.filter((type) => !present.includes(type));
  const fail = async (reason, message, status = 409) => {
    await logAudit({
      req, actor: admin, action: "dossier.remind", outcome: "failure",
      resourceType: "assignment", resourceId: assignment._id, details: { reason },
    });
    throw new AppError(message, status);
  };
  if (missing.length === 0) await fail("already_complete", "This dossier is already complete.");

  const studentName = assignment.student
    ? `${assignment.student.firstName} ${assignment.student.lastName}`
    : "l'étudiant";

  let target;
  let userIds;
  let payload;
  if (missing.includes(DOCUMENT_TYPE.DEFENSE_AUTHORIZATION)) {
    target = "teacher";
    userIds = await findTeacherUserIds(assignment.teacher);
    payload = {
      type: REMINDER_TYPE,
      title: "Rappel : document attendu",
      message: `L'autorisation de soutenance de ${studentName} n'a pas encore été déposée.`,
      link: "/enseignant/documents",
    };
  } else {
    target = "student";
    userIds = await findStudentUserIds(assignment.student._id);
    payload = {
      type: REMINDER_TYPE,
      title: "Rappel : documents attendus",
      message: `Il vous reste à déposer : ${missing.map((type) => DOCUMENT_LABELS_FR[type]).join(", ")}.`,
      link: "/etudiant/documents",
    };
  }
  payload.reference = String(assignment._id);

  if (userIds.length === 0) {
    await fail("no_active_account", "The person to remind has no active account.");
  }

  // Anti-spam: one reminder per dossier and person every REMINDER_COOLDOWN_HOURS
  const since = new Date(Date.now() - REMINDER_COOLDOWN_HOURS * 3600 * 1000);
  const alreadyReminded = await Notification.exists({
    user: mongoose.trusted({ $in: userIds }),
    type: REMINDER_TYPE,
    reference: payload.reference,
    createdAt: mongoose.trusted({ $gt: since }),
  });
  if (alreadyReminded) {
    await fail("cooldown", "A reminder was already sent recently for this dossier.");
  }

  const count = await createNotifications(userIds, payload);
  await logAudit({
    req, actor: admin, action: "dossier.remind", outcome: "success",
    resourceType: "assignment", resourceId: assignment._id, details: { target },
  });
  return { target, count };
}