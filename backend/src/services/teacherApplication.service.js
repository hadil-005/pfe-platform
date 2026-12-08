// =====================================================
// backend/src/services/teacherApplication.service.js
// A teacher reviews the applications received for HIS subjects:
// list, accept (= assign the student), refuse, list his students.
//
// Rules (enforced here AND by unique indexes in the database):
//  - the teacher only touches applications of his own subjects (404 otherwise)
//  - only a PENDING application can be decided
//  - accepting needs a subject that is still validated and has a free seat
//  - a student has at most one active assignment per year
//  - an application is accepted at most once
// =====================================================

import mongoose from "mongoose";
import {
  RULES, SUBJECT_STATUS, APPLICATION_STATUS, ASSIGNMENT_STATUS,
} from "../config/constants.js";
import { Application, Assignment, Subject } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { assertTeacherOwns } from "../utils/ownership.js";
import { takenPlacesBySubject } from "./places.service.js";
import { notifyApplicationDecision } from "./notificationEvents.service.js";
// ---------- CONFIGURATION ----------
const YEAR = RULES.CURRENT_ACADEMIC_YEAR;
// Subjects that can have applications (a closed subject keeps its history)
const OPEN_SUBJECT_STATUSES = [SUBJECT_STATUS.VALIDATED, SUBJECT_STATUS.CLOSED];
// Note stored on the other applications of a student who has just been assigned
const AUTO_WITHDRAW_COMMENT = "Retirée automatiquement : vous avez été affecté à un autre sujet.";
// The student information a teacher may see
const STUDENT_FIELDS = "firstName lastName studentNumber email formation specialty group";
// -----------------------------------

const teacherIdOf = (user) => user.teacher?._id ?? user.teacher;

// ----- What the teacher receives (explicit whitelists) -----
function toStudentView(student) {
  return student
    ? {
        name: `${student.firstName} ${student.lastName}`,
        studentNumber: student.studentNumber,
        email: student.email,
        formation: student.formation,
        specialty: student.specialty,
        group: student.group,
      }
    : null;
}

export function toTeacherApplicationView(application) {
  const subject = application.subject;
  return {
    id: String(application._id),
    status: application.status,
    motivation: application.motivation ?? "",
    decisionComment: application.decisionComment ?? null,
    createdAt: application.createdAt,
    decidedAt: application.decidedAt ?? null,
    subject: subject ? { id: String(subject._id), title: subject.title } : null,
    student: toStudentView(application.student),
  };
}

function loadView(applicationId) {
  return Application.findById(applicationId)
    .populate("student", STUDENT_FIELDS)
    .populate("subject", "title");
}

// Loads an application and checks it belongs to a subject of this teacher
async function loadOwnApplication(user, applicationId) {
  const application = await Application.findById(applicationId).populate(
    "subject", "title teacher status maxStudents academicYear"
  );
  if (!application || !application.subject) throw new AppError("Resource not found.", 404);
  assertTeacherOwns(user, application.subject.teacher); // somebody else's: 404
  return application;
}

// Records a refused attempt in the audit log, then answers 409
async function reject(req, user, application, action, reason, message) {
  await logAudit({
    req, actor: user, action, outcome: "failure",
    resourceType: "application", resourceId: application._id, details: { reason },
  });
  throw new AppError(message, 409);
}

// ---------- Listing ----------
export async function listTeacherApplications(user, { subject, status, page, limit }) {
  const ownSubjects = (
    await Subject.find({ teacher: teacherIdOf(user), academicYear: YEAR })
      .select("title status maxStudents")
      .sort({ title: 1 })
  ).filter((item) => OPEN_SUBJECT_STATUSES.includes(item.status));
  const ownIds = ownSubjects.map((item) => item._id);

  // Filtering on one subject: it must be one of HIS subjects (else 404)
  let scopeIds = ownIds;
  if (subject) {
    scopeIds = ownIds.filter((id) => String(id) === subject.toLowerCase());
    if (scopeIds.length === 0) throw new AppError("Resource not found.", 404);
  }

  // trusted(): our own "$in" operator must pass the anti-injection filter (Day 2)
  const filter = { subject: mongoose.trusted({ $in: scopeIds }), ...(status ? { status } : {}) };

  const [applications, total, grouped, pendingGrouped, taken] = await Promise.all([
    Application.find(filter)
      .sort({ createdAt: 1, _id: 1 }) // first come, first served
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("student", STUDENT_FIELDS)
      .populate("subject", "title"),
    Application.countDocuments(filter),
    Application.aggregate([
      { $match: { subject: { $in: scopeIds } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Application.aggregate([
      { $match: { subject: { $in: ownIds }, status: APPLICATION_STATUS.PENDING } },
      { $group: { _id: "$subject", count: { $sum: 1 } } },
    ]),
    takenPlacesBySubject(ownIds),
  ]);

  // Number of applications per status (for the tabs)
  const counts = Object.fromEntries(Object.values(APPLICATION_STATUS).map((value) => [value, 0]));
  for (const { _id, count } of grouped) counts[_id] = count;
  counts.all = grouped.reduce((sum, { count }) => sum + count, 0);

  // One line per subject: places left and pending applications
  const pendingBySubject = new Map(pendingGrouped.map(({ _id, count }) => [String(_id), count]));
  const subjects = ownSubjects.map((item) => ({
    id: String(item._id),
    title: item.title,
    status: item.status,
    maxStudents: item.maxStudents,
    placesLeft: Math.max(item.maxStudents - (taken.get(String(item._id)) ?? 0), 0),
    pendingCount: pendingBySubject.get(String(item._id)) ?? 0,
  }));

  return {
    items: applications.map(toTeacherApplicationView),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts,
    subjects,
  };
}

// ---------- Accept = assign the student ----------
export async function acceptApplication(user, applicationId, { comment } = {}, req) {
  const application = await loadOwnApplication(user, applicationId);
  const subject = application.subject;

  // 1) Checks
  if (application.status !== APPLICATION_STATUS.PENDING) {
    await reject(req, user, application, "application.accept",
      `application_${application.status}`, "Only a pending application can be accepted.");
  }
  if (subject.status !== SUBJECT_STATUS.VALIDATED || subject.academicYear !== YEAR) {
    await reject(req, user, application, "application.accept",
      "subject_not_open", "This subject is no longer open.");
  }

  // 2) Create the assignment on the first free seat (1, 2...). The database refuses:
  //    - a seat already taken      -> we try the next seat (none left = subject full)
  //    - a second assignment for the student, or for the same application -> 409
  let assignment = null;
  for (let seat = 1; seat <= subject.maxStudents && !assignment; seat++) {
    try {
      assignment = await Assignment.create({
        student: application.student,
        subject: subject._id,
        teacher: subject.teacher,
        application: application._id,
        academicYear: YEAR,
        status: ASSIGNMENT_STATUS.ACTIVE,
        assignedBy: user._id,
        seat,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const pattern = error.keyPattern ?? {};
      if ("seat" in pattern) continue; // seat taken: try the next one
      if ("application" in pattern) {
        await reject(req, user, application, "application.accept",
          "already_processed", "This application was already processed.");
      }
      await reject(req, user, application, "application.accept",
        "student_already_assigned", "This student already has a definitive assignment.");
    }
  }
  if (!assignment) {
    await reject(req, user, application, "application.accept",
      "subject_full", "This subject has no place left.");
  }

  // 3) Mark the application accepted, ONLY if it is still pending
  const now = new Date();
  const accepted = await Application.findOneAndUpdate(
    { _id: application._id, status: APPLICATION_STATUS.PENDING },
    {
      $set: {
        status: APPLICATION_STATUS.ACCEPTED,
        decidedBy: user._id,
        decidedAt: now,
        ...(comment ? { decisionComment: comment } : {}),
      },
    },
    { new: true }
  );
  if (!accepted) {
    // The student withdrew in the meantime: UNDO step 2
    await Assignment.deleteOne({ _id: assignment._id }).catch((error) =>
      console.error("[ASSIGNMENT] Could not undo an assignment:", error.message)
    );
    await reject(req, user, application, "application.accept",
      "modified_in_meantime", "The application was modified in the meantime. Reload and try again.");
  }

  // 4) The student's other pending applications are withdrawn (non-critical)
  try {
    await Application.updateMany(
      {
        student: application.student,
        academicYear: YEAR,
        status: APPLICATION_STATUS.PENDING,
        _id: mongoose.trusted({ $ne: application._id }),
      },
      {
        $set: { status: APPLICATION_STATUS.WITHDRAWN, decisionComment: AUTO_WITHDRAW_COMMENT },
        $unset: { slot: 1 },
      }
    );
  } catch (error) {
    console.error("[ASSIGNMENT] Could not withdraw the other applications:", error.message);
  }

  await logAudit({
    req, actor: user, action: "assignment.create", outcome: "success",
    resourceType: "assignment", resourceId: assignment._id,
    details: { subject: String(subject._id), seat: assignment.seat },
  });
  await logAudit({
    req, actor: user, action: "application.accept", outcome: "success",
    resourceType: "application", resourceId: application._id,
  });

  await notifyApplicationDecision({ application, accepted: true });
  return loadView(application._id);
}

// ---------- Refuse ----------
export async function refuseApplication(user, applicationId, { comment } = {}, req) {
  const application = await loadOwnApplication(user, applicationId);

  if (application.status !== APPLICATION_STATUS.PENDING) {
    await reject(req, user, application, "application.refuse",
      `application_${application.status}`, "Only a pending application can be refused.");
  }

  // Only if still pending (a student withdrawing at the same moment cannot be overridden).
  // The student's quota place is released.
  const refused = await Application.findOneAndUpdate(
    { _id: application._id, status: APPLICATION_STATUS.PENDING },
    {
      $set: {
        status: APPLICATION_STATUS.REFUSED,
        decidedBy: user._id,
        decidedAt: new Date(),
        ...(comment ? { decisionComment: comment } : {}),
      },
      $unset: { slot: 1 },
    },
    { new: true }
  );
  if (!refused) {
    await reject(req, user, application, "application.refuse",
      "modified_in_meantime", "The application was modified in the meantime. Reload and try again.");
  }

  await logAudit({
    req, actor: user, action: "application.refuse", outcome: "success",
    resourceType: "application", resourceId: application._id,
  });

  await notifyApplicationDecision({ application, accepted: false });
  return loadView(application._id);
}

// ---------- The students a teacher supervises ----------
export async function listSupervisedAssignments(user, { subject }) {
  const assignments = await Assignment.find({
    teacher: teacherIdOf(user),
    academicYear: YEAR,
    status: ASSIGNMENT_STATUS.ACTIVE,
    ...(subject ? { subject } : {}),
  })
    .sort({ assignedAt: -1, _id: 1 })
    .populate("student", STUDENT_FIELDS)
    .populate("subject", "title");

  return {
    items: assignments.map((assignment) => ({
      id: String(assignment._id),
      assignedAt: assignment.assignedAt,
      student: toStudentView(assignment.student),
      subject: assignment.subject
        ? { id: String(assignment.subject._id), title: assignment.subject.title }
        : null,
    })),
  };
}