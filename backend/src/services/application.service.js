// =====================================================
// backend/src/services/application.service.js
// A student's applications: create, list, withdraw.
// Rules enforced here (and by the database):
//  - only a validated subject of the current year (else 404)
//  - not if the student already has a definitive assignment
//  - not if the subject has no place left
//  - one application per subject; a refused one cannot be redone;
//    a withdrawn one is reactivated
//  - at most MAX_APPLICATIONS_PER_STUDENT at the same time (unique slot)
//  - the student only touches his own applications (404 otherwise)
// =====================================================

import { RULES, SUBJECT_STATUS, APPLICATION_STATUS, ASSIGNMENT_STATUS } from "../config/constants.js";
import { Application, Assignment, Subject } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { assertStudentOwns } from "../utils/ownership.js";
import { notifyApplicationReceived } from "./notificationEvents.service.js";

// ---------- CONFIGURATION ----------
const YEAR = RULES.CURRENT_ACADEMIC_YEAR;
const MAX_ACTIVE = RULES.MAX_APPLICATIONS_PER_STUDENT;
// How the subject is loaded together with each application
const SUBJECT_POPULATE = {
  path: "subject",
  select: "title domain status teacher",
  populate: { path: "teacher", select: "firstName lastName" },
};
// -----------------------------------

const studentIdOf = (user) => user.student?._id ?? user.student;

// What a student receives about his application (explicit whitelist)
export function toStudentApplicationView(application) {
  const subject = application.subject;
  const hasSubject = subject && subject.title;
  return {
    id: String(application._id),
    status: application.status,
    motivation: application.motivation ?? "",
    decisionComment: application.decisionComment ?? null,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    decidedAt: application.decidedAt ?? null,
    subject: hasSubject
      ? {
          id: String(subject._id),
          title: subject.title,
          domain: subject.domain ?? null,
          teacherName: subject.teacher
            ? `${subject.teacher.firstName} ${subject.teacher.lastName}`
            : null,
          // false when the subject was closed in the meantime
          open: subject.status === SUBJECT_STATUS.VALIDATED,
        }
      : null,
  };
}

function loadWithSubject(applicationId) {
  return Application.findById(applicationId).populate(SUBJECT_POPULATE);
}

// Records the refusal in the audit log, then answers 409
async function refuse(req, user, subject, reason, message) {
  await logAudit({
    req, actor: user, action: "application.create", outcome: "failure",
    resourceType: "subject", resourceId: subject._id, details: { reason },
  });
  throw new AppError(message, 409);
}

// Reactivates a withdrawn application, taking a quota slot
function reactivate(applicationId, slot, motivation) {
  return Application.findOneAndUpdate(
    { _id: applicationId, status: APPLICATION_STATUS.WITHDRAWN },
    {
      $set: { status: APPLICATION_STATUS.PENDING, slot, motivation: motivation ?? "" },
      $unset: { decidedBy: 1, decidedAt: 1, decisionComment: 1 },
    },
    { new: true }
  );
}

export async function listStudentApplications(user) {
  const applications = await Application.find({ student: studentIdOf(user), academicYear: YEAR })
    .sort({ createdAt: -1, _id: 1 })
    .populate(SUBJECT_POPULATE);

  // Applications holding a slot are the active ones (pending or accepted)
  const used = applications.filter((application) => application.slot != null).length;
  return {
    items: applications.map(toStudentApplicationView),
    quota: { used, max: MAX_ACTIVE, remaining: Math.max(MAX_ACTIVE - used, 0) },
  };
}

export async function createApplication(user, { subjectId, motivation }, req) {
  const studentId = studentIdOf(user);

  // 1) The subject must be visible to students (validated, current year)
  const subject = await Subject.findOne({
    _id: subjectId, academicYear: YEAR, status: SUBJECT_STATUS.VALIDATED,
  }).select("title maxStudents teacher");
  if (!subject) throw new AppError("Resource not found.", 404);

  // 2) A student with a definitive assignment cannot apply anymore
  const alreadyAssigned = await Assignment.exists({
    student: studentId, academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE,
  });
  if (alreadyAssigned) {
    await refuse(req, user, subject, "already_assigned", "You already have a definitive assignment.");
  }

  // 3) The subject must still have a place
  const taken = await Assignment.countDocuments({
    subject: subject._id, status: ASSIGNMENT_STATUS.ACTIVE,
  });
  if (taken >= subject.maxStudents) {
    await refuse(req, user, subject, "subject_full", "This subject has no place left.");
  }

  // 4) One application per subject
  const existing = await Application.findOne({ student: studentId, subject: subject._id });
  if (existing && existing.status !== APPLICATION_STATUS.WITHDRAWN) {
    const message = existing.status === APPLICATION_STATUS.REFUSED
      ? "Your application to this subject was refused."
      : "You have already applied to this subject.";
    await refuse(req, user, subject, `existing_${existing.status}`, message);
  }

  // 5) Take the first free quota slot (1, 2, 3...). A slot already used makes the
  // database answer "duplicate key": we try the next one. Simultaneous requests
  // cannot obtain the same slot.
  for (let slot = 1; slot <= MAX_ACTIVE; slot++) {
    try {
      const application = existing
        ? await reactivate(existing._id, slot, motivation)
        : await Application.create({
            student: studentId,
            subject: subject._id,
            academicYear: YEAR,
            motivation,
            status: APPLICATION_STATUS.PENDING,
            slot,
          });
      // null = the withdrawn application changed in the meantime (double click)
      if (!application) throw new AppError("You have already applied to this subject.", 409);

      await logAudit({
        req, actor: user, action: "application.create", outcome: "success",
        resourceType: "application", resourceId: application._id,
        details: { subject: String(subject._id), reactivated: Boolean(existing) },
      });
            if (!existing) {
        await notifyApplicationReceived({ student: user.student, subject });
      }
      return loadWithSubject(application._id);
    } catch (error) {
      if (error.code === 11000) {
        if (error.keyPattern && "slot" in error.keyPattern) continue; // slot taken: next one
        throw new AppError("You have already applied to this subject.", 409); // same subject twice
      }
      throw error;
    }
  }

  await refuse(
    req, user, subject, "quota_reached",
    `You can apply to at most ${MAX_ACTIVE} subjects at the same time. Withdraw an application first.`
  );
}

export async function withdrawApplication(user, applicationId, req) {
  const studentId = studentIdOf(user);

  const application = await Application.findById(applicationId);
  if (!application) throw new AppError("Resource not found.", 404);
  assertStudentOwns(user, application.student); // somebody else's: 404

  if (application.status !== APPLICATION_STATUS.PENDING) {
    throw new AppError("Only a pending application can be withdrawn.", 409);
  }

  // The expected status is part of the filter: only ONE of two simultaneous
  // requests can succeed. The slot is released.
  const updated = await Application.findOneAndUpdate(
    { _id: application._id, student: studentId, status: APPLICATION_STATUS.PENDING },
    { $set: { status: APPLICATION_STATUS.WITHDRAWN }, $unset: { slot: 1 } },
    { new: true }
  );
  if (!updated) throw new AppError("The application was modified in the meantime. Reload and try again.", 409);

    await logAudit({
    req, actor: user, action: "application.withdraw", outcome: "success",
    resourceType: "application", resourceId: application._id,
  });

  return loadWithSubject(application._id);


}