// =====================================================
// backend/src/services/assignmentReport.service.js
// What the administrator sees about assignments:
//  - one line per STUDENT (all institutional records): assigned / pending /
//    unassigned, with subject and supervisor
//  - one line per published SUBJECT: supervisor, assigned students,
//    applications, places
// Filtering and searching are done in memory (a few thousand lines at most):
// accent-insensitive, and the search text never becomes a database pattern.
// =====================================================

import {
  RULES, SUBJECT_STATUS, APPLICATION_STATUS, ASSIGNMENT_STATUS,
} from "../config/constants.js";
import { Student, Teacher, Subject, Assignment, Application } from "../models/index.js";
import { normalizeText } from "../utils/text.js";

// ---------- CONFIGURATION ----------
const YEAR = RULES.CURRENT_ACADEMIC_YEAR;
export const REPORT_STATUS = Object.freeze({
  ASSIGNED: "assigned",
  PENDING: "pending",
  UNASSIGNED: "unassigned",
});
// Subjects that are (or were) open to applications
const PUBLISHED = [SUBJECT_STATUS.VALIDATED, SUBJECT_STATUS.CLOSED];
// -----------------------------------

const byText = (a, b) => a.localeCompare(b, "fr", { sensitivity: "base" });
const searchWords = (q) => normalizeText(q).split(/\s+/).filter(Boolean);
const matchesAll = (words, text) => {
  const haystack = normalizeText(text);
  return words.every((word) => haystack.includes(word));
};
const paginate = (rows, page, limit) => ({
  items: rows.slice((page - 1) * limit, page * limit),
  page,
  limit,
  total: rows.length,
  pages: Math.max(1, Math.ceil(rows.length / limit)),
});

async function getTeacherOptions() {
  const teachers = await Teacher.find().select("firstName lastName").lean();
  return teachers
    .map((teacher) => ({ id: String(teacher._id), name: `${teacher.firstName} ${teacher.lastName}` }))
    .sort((a, b) => byText(a.name, b.name));
}

// Values of the filter drop-downs (taken from ALL students, not only the filtered ones)
async function getReportOptions() {
  const [students, teachers] = await Promise.all([
    Student.find().select("formation specialty group").lean(),
    getTeacherOptions(),
  ]);
  const distinct = (field) => [...new Set(students.map((student) => student[field]))].sort(byText);
  return {
    formations: distinct("formation"),
    specialties: distinct("specialty"),
    groups: distinct("group"),
    teachers,
  };
}

// ---------- Students ----------
// All the rows matching the filters (no pagination): used by the list AND the export
export async function buildReportRows({ q, formation, specialty, group, teacher, status } = {}) {
  const studentFilter = {};
  if (formation) studentFilter.formation = formation;
  if (specialty) studentFilter.specialty = specialty;
  if (group) studentFilter.group = group;

  const [students, assignments, pendingGrouped] = await Promise.all([
    Student.find(studentFilter)
      .select("firstName lastName studentNumber email formation specialty group")
      .lean(),
    Assignment.find({ academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE })
      .select("student teacher assignedAt")
      .populate("subject", "title")
      .populate("teacher", "firstName lastName")
      .lean(),
    Application.aggregate([
      { $match: { academicYear: YEAR, status: APPLICATION_STATUS.PENDING } },
      { $group: { _id: "$student", count: { $sum: 1 } } },
    ]),
  ]);

  const assignmentByStudent = new Map(assignments.map((item) => [String(item.student), item]));
  const hasPending = new Set(pendingGrouped.map(({ _id }) => String(_id)));

  let rows = students.map((student) => {
    const assignment = assignmentByStudent.get(String(student._id));
    let rowStatus = REPORT_STATUS.UNASSIGNED;
    if (assignment) rowStatus = REPORT_STATUS.ASSIGNED;
    else if (hasPending.has(String(student._id))) rowStatus = REPORT_STATUS.PENDING;

    return {
      id: String(student._id),
      studentNumber: student.studentNumber,
      name: `${student.lastName} ${student.firstName}`,
      email: student.email,
      formation: student.formation,
      specialty: student.specialty,
      group: student.group,
      subject: assignment?.subject?.title ?? null,
      supervisor: assignment?.teacher
        ? `${assignment.teacher.firstName} ${assignment.teacher.lastName}`
        : null,
      assignedAt: assignment?.assignedAt ?? null,
      status: rowStatus,
      teacherId: assignment?.teacher ? String(assignment.teacher._id) : null, // internal: removed below
    };
  });

  // Filter by teacher: the students assigned to HIS subjects
  if (teacher) rows = rows.filter((row) => row.teacherId === teacher.toLowerCase());

  // Search: every word must match the student, the subject or the supervisor
  const words = searchWords(q);
  if (words.length > 0) {
    rows = rows.filter((row) =>
      matchesAll(words, [row.name, row.studentNumber, row.email, row.subject, row.supervisor].join(" "))
    );
  }

  // Counters are computed BEFORE the status filter (they feed the status tabs)
  const summary = {
    total: rows.length,
    assigned: rows.filter((row) => row.status === REPORT_STATUS.ASSIGNED).length,
    pending: rows.filter((row) => row.status === REPORT_STATUS.PENDING).length,
    unassigned: rows.filter((row) => row.status === REPORT_STATUS.UNASSIGNED).length,
  };

  if (status) rows = rows.filter((row) => row.status === status);
  rows.sort((a, b) => byText(a.name, b.name));

  return { rows: rows.map(({ teacherId, ...row }) => row), summary };
}

export async function getAssignmentReport(filters) {
  const { page, limit, ...rest } = filters;
  const [{ rows, summary }, options] = await Promise.all([buildReportRows(rest), getReportOptions()]);
  return { ...paginate(rows, page, limit), summary, options };
}

// ---------- Subjects ----------
export async function getSubjectsOverview({ q, teacher, flag, page, limit }) {
  const [subjects, assignments, grouped, teachers] = await Promise.all([
    Subject.find({ academicYear: YEAR, ...(teacher ? { teacher } : {}) })
      .select("title domain status maxStudents")
      .populate("teacher", "firstName lastName")
      .lean(),
    Assignment.find({ academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE })
      .select("subject student")
      .populate("student", "firstName lastName studentNumber")
      .lean(),
    Application.aggregate([
      { $match: { academicYear: YEAR } },
      { $group: { _id: { subject: "$subject", status: "$status" }, count: { $sum: 1 } } },
    ]),
    getTeacherOptions(),
  ]);

  const studentsBySubject = new Map();
  for (const assignment of assignments) {
    if (!assignment.student) continue;
    const key = String(assignment.subject);
    const list = studentsBySubject.get(key) ?? [];
    list.push({
      name: `${assignment.student.lastName} ${assignment.student.firstName}`,
      studentNumber: assignment.student.studentNumber,
    });
    studentsBySubject.set(key, list);
  }

  const applicationsBySubject = new Map();
  for (const { _id, count } of grouped) {
    const key = String(_id.subject);
    const entry = applicationsBySubject.get(key) ??
      { pending: 0, accepted: 0, refused: 0, withdrawn: 0, total: 0 };
    entry[_id.status] = count;
    entry.total += count;
    applicationsBySubject.set(key, entry);
  }

  let rows = subjects
    .filter((subject) => PUBLISHED.includes(subject.status))
    .map((subject) => {
      const key = String(subject._id);
      const students = studentsBySubject.get(key) ?? [];
      const applications = applicationsBySubject.get(key) ??
        { pending: 0, accepted: 0, refused: 0, withdrawn: 0, total: 0 };
      return {
        id: key,
        title: subject.title,
        domain: subject.domain ?? null,
        status: subject.status,
        teacherName: subject.teacher ? `${subject.teacher.firstName} ${subject.teacher.lastName}` : null,
        maxStudents: subject.maxStudents,
        placesLeft: Math.max(subject.maxStudents - students.length, 0),
        students,
        applications,
      };
    });

  const words = searchWords(q);
  if (words.length > 0) {
    rows = rows.filter((row) => matchesAll(words, `${row.title} ${row.teacherName ?? ""} ${row.domain ?? ""}`));
  }

  // Counters are computed BEFORE the flag filter (they feed the tabs)
  const summary = {
    published: rows.length,
    noApplications: rows.filter((row) => row.applications.total === 0).length,
    noAssignment: rows.filter((row) => row.students.length === 0).length,
    full: rows.filter((row) => row.placesLeft === 0).length,
  };

  if (flag === "no_applications") rows = rows.filter((row) => row.applications.total === 0);
  if (flag === "no_assignment") rows = rows.filter((row) => row.students.length === 0);
  if (flag === "full") rows = rows.filter((row) => row.placesLeft === 0);
  rows.sort((a, b) => byText(a.title, b.title));

  return { ...paginate(rows, page, limit), summary, options: { teachers } };
}