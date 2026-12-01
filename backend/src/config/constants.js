// =====================================================
// backend/src/config/constants.js
// Single source of truth for roles, statuses and business
// rules. Change a rule HERE and the whole app follows.
// =====================================================

export const ROLES = Object.freeze({
  ADMIN: "admin",
  TEACHER: "teacher",
  STUDENT: "student",
});

export const USER_STATUS = Object.freeze({
  PENDING: "pending",   // account exists but not activated yet
  ACTIVE: "active",
  DISABLED: "disabled", // blocked by an administrator
});

export const SUBJECT_STATUS = Object.freeze({
  DRAFT: "draft",
  SUBMITTED: "submitted",
  UNDER_REVIEW: "under_review",
  TO_MODIFY: "to_modify",
  VALIDATED: "validated",
  REFUSED: "refused",
  CLOSED: "closed",
});

export const APPLICATION_STATUS = Object.freeze({
  PENDING: "pending",
  ACCEPTED: "accepted",
  REFUSED: "refused",
  WITHDRAWN: "withdrawn",
});

export const ASSIGNMENT_STATUS = Object.freeze({
  ACTIVE: "active",
  CANCELLED: "cancelled",
});

export const DOCUMENT_TYPE = Object.freeze({
  DEFENSE_AUTHORIZATION: "defense_authorization", // deposited by the teacher
  FINAL_THESIS: "final_thesis",                   // deposited by the student
  PLAGIARISM_REPORT: "plagiarism_report",         // deposited by the student
  DEFENSE_REPORT: "defense_report",               // deposited after the defense
});

export const DEFENSE_STATUS = Object.freeze({
  SCHEDULED: "scheduled",
  COMPLETED: "completed",
  REPORT_DEPOSITED: "report_deposited",
  CANCELLED: "cancelled",
});

export const JURY_ROLE = Object.freeze({
  PRESIDENT: "president",
  MEMBER: "member",
});

// ---------- BUSINESS RULES (adjust to your university) ----------
export const RULES = Object.freeze({
  CURRENT_ACADEMIC_YEAR: "2026-2027",
  MIN_SUBJECTS_PER_TEACHER: 2,
  MAX_SUBJECTS_PER_TEACHER: 3,
  MAX_STUDENTS_PER_SUBJECT: 3,       // upper limit a teacher can choose
  MAX_APPLICATIONS_PER_STUDENT: 5,   // how many subjects a student can apply to
  JURY_SIZE: 3,
});

// ---------- SUBJECT DOMAINS (adapt to your university) ----------
// Teachers choose ONE domain per subject; students filter the catalogue by domain.
// The same list exists in frontend/src/config/subjects.js: keep both identical.
export const SUBJECT_DOMAINS = Object.freeze([
  "Intelligence artificielle et apprentissage automatique",
  "Développement web et mobile",
  "Réseaux, systèmes et sécurité",
  "Systèmes d'information et bases de données",
  "Données et big data",
  "Systèmes embarqués et IoT",
  "Génie logiciel",
  "Autre",
]);

// ---------- FORMAT CHECKS ----------
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/; // "08:30"
export const SHA256_REGEX = /^[a-f0-9]{64}$/;