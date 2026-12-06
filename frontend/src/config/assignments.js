// =====================================================
// frontend/src/config/assignments.js
// Texts, tabs and settings of the administrator's assignment pages.
// =====================================================

// tone = color of the badge: neutral | primary | success | warning | danger
export const ASSIGNMENT_STATUS_INFO = Object.freeze({
  assigned: { label: "Affecté", tone: "success" },
  pending: { label: "En attente", tone: "warning" },
  unassigned: { label: "Non affecté", tone: "danger" },
});

export const ADMIN_ASSIGNMENT_VIEWS = Object.freeze([
  { key: "students", label: "Étudiants" },
  { key: "subjects", label: "Sujets" },
  { key: "consistency", label: "Cohérence" },
]);

export const REPORT_PAGE_SIZE = 20;
export const SUBJECTS_PAGE_SIZE = 15;
export const SEARCH_MAX_LENGTH = 100;

// Status tabs of the students view (key "" = all). summaryKey: counter sent by the API
export const STATUS_TABS = Object.freeze([
  { key: "", label: "Tous", summaryKey: "total" },
  { key: "assigned", label: "Affectés", summaryKey: "assigned" },
  { key: "pending", label: "En attente", summaryKey: "pending" },
  { key: "unassigned", label: "Non affectés", summaryKey: "unassigned" },
]);

// Tabs of the subjects view (key "" = all published subjects)
export const SUBJECT_TABS = Object.freeze([
  { key: "", label: "Tous les sujets publiés", summaryKey: "published" },
  { key: "no_applications", label: "Sans candidature", summaryKey: "noApplications" },
  { key: "no_assignment", label: "Sans étudiant affecté", summaryKey: "noAssignment" },
  { key: "full", label: "Complets", summaryKey: "full" },
]);

// What each problem found by the consistency check means, in plain French
export const CONSISTENCY_ISSUES = Object.freeze({
  application_not_accepted: {
    title: "Affectation sans candidature acceptée",
    explanation: "L'affectation existe, mais la candidature correspondante n'est pas au statut « acceptée ».",
  },
  application_mismatch: {
    title: "Candidature et affectation différentes",
    explanation: "La candidature liée à l'affectation concerne un autre étudiant ou un autre sujet.",
  },
  teacher_mismatch: {
    title: "Encadrant différent de celui du sujet",
    explanation: "L'encadrant de l'affectation n'est pas l'enseignant qui a proposé le sujet.",
  },
  subject_not_published: {
    title: "Affectation sur un sujet non publié",
    explanation: "Le sujet n'est ni validé ni clôturé (il a peut-être été refusé ou repassé en brouillon).",
  },
  over_capacity: {
    title: "Sujet au-delà de sa capacité",
    explanation: "Il y a plus d'étudiants affectés à ce sujet que de places prévues.",
  },
  multiple_assignments: {
    title: "Étudiant avec plusieurs affectations",
    explanation: "Cet étudiant est affecté à plus d'un sujet en même temps.",
  },
  accepted_without_assignment: {
    title: "Candidature acceptée sans affectation",
    explanation: "Une candidature est « acceptée » mais aucune affectation ne lui correspond.",
  },
  orphan_reference: {
    title: "Affectation incomplète",
    explanation: "L'affectation fait référence à un étudiant, un sujet ou un enseignant qui n'existe plus.",
  },
  pending_for_assigned_student: {
    title: "Candidature en attente d'un étudiant déjà affecté",
    explanation: "Cet étudiant a un projet, mais une de ses candidatures est restée « en attente ».",
  },
});
export const CONSISTENCY_ADVICE =
  "Notez ces informations et transmettez-les à l'équipe technique : la vérification ne modifie jamais les données.";