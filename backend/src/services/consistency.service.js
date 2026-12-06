// =====================================================
// backend/src/services/consistency.service.js
// Checks that assignments, applications and subjects agree with each other.
// It only REPORTS: it never repairs anything by itself.
// The unique indexes already make most of these cases impossible; this
// check catches what a bug, an interrupted operation or a manual edit of
// the database could still leave behind.
// =====================================================

import {
  RULES, SUBJECT_STATUS, APPLICATION_STATUS, ASSIGNMENT_STATUS,
} from "../config/constants.js";
import { Application, Assignment } from "../models/index.js";

// ---------- CONFIGURATION ----------
const YEAR = RULES.CURRENT_ACADEMIC_YEAR;
const PUBLISHED = [SUBJECT_STATUS.VALIDATED, SUBJECT_STATUS.CLOSED];
// -----------------------------------

export async function checkConsistency() {
  const [assignments, acceptedApplications, pendingApplications] = await Promise.all([
    Assignment.find({ academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE })
      .populate("student", "firstName lastName studentNumber")
      .populate("subject", "title status maxStudents teacher")
      .populate("teacher", "firstName lastName")
      .populate("application", "status student subject")
      .lean(),
    Application.find({ academicYear: YEAR, status: APPLICATION_STATUS.ACCEPTED })
      .populate("student", "firstName lastName studentNumber")
      .populate("subject", "title")
      .lean(),
    Application.find({ academicYear: YEAR, status: APPLICATION_STATUS.PENDING })
      .select("student subject")
      .populate("subject", "title")
      .lean(),
  ]);

  const issues = [];
  // student / subject can be null (a missing record): we only describe what we have
  const add = (type, severity, student, subject) =>
    issues.push({
      type,
      severity,
      student: student ? `${student.lastName} ${student.firstName}` : null,
      studentNumber: student?.studentNumber ?? null,
      subject: subject?.title ?? null,
    });

  const bySubject = new Map();
  const byStudent = new Map();
  const studentById = new Map();

  for (const assignment of assignments) {
    const { student, subject, teacher, application } = assignment;

    // A reference points to a record that no longer exists
    if (!student || !subject || !teacher || !application) {
      add("orphan_reference", "error", student, subject);
      continue;
    }

    if (application.status !== APPLICATION_STATUS.ACCEPTED) {
      add("application_not_accepted", "error", student, subject);
    }
    if (
      String(application.student) !== String(student._id) ||
      String(application.subject) !== String(subject._id)
    ) {
      add("application_mismatch", "error", student, subject);
    }
    if (String(teacher._id) !== String(subject.teacher)) {
      add("teacher_mismatch", "error", student, subject);
    }
    if (!PUBLISHED.includes(subject.status)) {
      add("subject_not_published", "error", student, subject);
    }

    bySubject.set(String(subject._id), [...(bySubject.get(String(subject._id)) ?? []), assignment]);
    byStudent.set(String(student._id), [...(byStudent.get(String(student._id)) ?? []), assignment]);
    studentById.set(String(student._id), student);
  }

  for (const list of bySubject.values()) {
    if (list.length > list[0].subject.maxStudents) add("over_capacity", "error", null, list[0].subject);
  }
  for (const list of byStudent.values()) {
    if (list.length > 1) add("multiple_assignments", "error", list[0].student, null);
  }

  // An accepted application must have its assignment
  const assignedApplications = new Set(
    assignments.filter((item) => item.application).map((item) => String(item.application._id))
  );
  for (const application of acceptedApplications) {
    if (!assignedApplications.has(String(application._id))) {
      add("accepted_without_assignment", "error", application.student, application.subject);
    }
  }

  // A student who is assigned should have no other pending application left.
// Do not duplicate the error when the pending application is the one
// already referenced by an inconsistent assignment.
const assignedApplicationIds = new Set(
  assignments
    .filter((item) => item.application)
    .map((item) => String(item.application._id))
);

for (const application of pendingApplications) {
  const student = studentById.get(String(application.student));

  if (student && !assignedApplicationIds.has(String(application._id))) {
    add("pending_for_assigned_student", "warning", student, application.subject);
  }
}

  issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));

  return {
    checkedAt: new Date(),
    summary: {
      assignmentsChecked: assignments.length,
      errors: issues.filter((issue) => issue.severity === "error").length,
      warnings: issues.filter((issue) => issue.severity === "warning").length,
    },
    issues,
  };
}