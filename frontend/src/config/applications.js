// =====================================================
// frontend/src/config/applications.js
// Everything the application pages need: statuses, tabs, limits, addresses.
// =====================================================

// tone = color of the badge: neutral | primary | success | warning | danger
export const APPLICATION_STATUS_INFO = Object.freeze({
  pending: { label: "En attente", tone: "warning" },
  accepted: { label: "Acceptée", tone: "success" },
  refused: { label: "Refusée", tone: "danger" },
  withdrawn: { label: "Retirée", tone: "neutral" },
});

// ---------- LIMITS (same as the backend) ----------
export const MOTIVATION_MAX_LENGTH = 1500;
export const COMMENT_MAX_LENGTH = 1000;
export const TEACHER_PAGE_SIZE = 10;

// Filter tabs of the teacher's page. status = null means "all".
export const TEACHER_TABS = Object.freeze([
  { key: "pending", label: "En attente", status: "pending" },
  { key: "accepted", label: "Acceptées", status: "accepted" },
  { key: "refused", label: "Refusées", status: "refused" },
  { key: "withdrawn", label: "Retirées", status: "withdrawn" },
  { key: "all", label: "Toutes", status: null },
]);

// ---------- ADDRESSES OF THE PAGES ----------
export const STUDENT_PAGES = Object.freeze({
  applications: "/etudiant/candidatures",
  project: "/etudiant/projet",
  documents: "/etudiant/documents",
});
export const TEACHER_PAGES = Object.freeze({
  subjects: "/enseignant/sujets",
  applications: "/enseignant/candidatures",
  students: "/enseignant/etudiants",
  documents: "/enseignant/documents",
});