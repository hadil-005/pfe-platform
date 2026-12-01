// =====================================================
// frontend/src/config/subjects.js
// Everything the subject pages need to know: statuses (labels,
// colors), field limits, and addresses of the pages.
// The limits MUST match backend/src/validators/subject.validators.js
// (the backend always has the last word).
// =====================================================

// tone = color of the badge: neutral | primary | success | warning | danger
export const SUBJECT_STATUS_INFO = Object.freeze({
  draft: {
    label: "Brouillon", tone: "neutral",
    help: "Visible par vous seul. Soumettez-le à l'administration quand il est prêt.",
  },
  submitted: {
    label: "Soumis", tone: "primary",
    help: "En attente de vérification par l'administration.",
  },
  under_review: {
    label: "En cours de vérification", tone: "primary",
    help: "L'administration examine actuellement votre sujet.",
  },
  to_modify: {
    label: "À modifier", tone: "warning",
    help: "L'administration demande des modifications. Corrigez le sujet puis soumettez-le à nouveau.",
  },
  validated: {
    label: "Validé", tone: "success",
    help: "Publié : les étudiants peuvent le consulter et candidater.",
  },
  refused: {
    label: "Refusé", tone: "danger",
    help: "Le sujet n'a pas été retenu. Il ne compte plus dans votre quota.",
  },
  closed: {
    label: "Clôturé", tone: "neutral",
    help: "Ce sujet n'est plus ouvert aux candidatures.",
  },
});

// What a teacher may do (the backend enforces the same rules)
export const EDITABLE_STATUSES = ["draft", "to_modify"];
export const DELETABLE_STATUSES = ["draft"];

// ---------- FIELD LIMITS ----------
export const SUBJECT_LIMITS = Object.freeze({
  title: { min: 5, max: 200 },
  description: { min: 20, max: 5000 },
  problem: { min: 10, max: 2000 },
  objectives: { min: 10, max: 3000 },
  optionalText: { max: 1000 },
  technologyName: { max: 60 },
  technologiesCount: { max: 20 },
  maxStudents: { min: 1, max: 3 },
});

// ---------- ADDRESSES OF THE PAGES ----------
export const TEACHER_ROUTES = Object.freeze({
  list: "/enseignant/sujets",
  create: "/enseignant/sujets/nouveau",
  detail: (id) => `/enseignant/sujets/${id}`,
  edit: (id) => `/enseignant/sujets/${id}/modifier`,
});

// ---------- SUBJECT DOMAINS ----------
// MUST be identical to SUBJECT_DOMAINS in backend/src/config/constants.js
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