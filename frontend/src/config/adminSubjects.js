// =====================================================
// frontend/src/config/adminSubjects.js
// Texts, tabs and settings of the administrator's subject pages.
// =====================================================

export const ADMIN_ROUTES = Object.freeze({
  list: "/admin/sujets",
  detail: (id) => `/admin/sujets/${id}`,
});

export const PAGE_SIZE = 10;

// Filter tabs. statuses = null means "all". The count shown on a tab is
// the sum of the counts of its statuses.
export const ADMIN_TABS = Object.freeze([
  { key: "todo", label: "À traiter", statuses: ["submitted", "under_review"] },
  { key: "to_modify", label: "À modifier", statuses: ["to_modify"] },
  { key: "validated", label: "Validés", statuses: ["validated"] },
  { key: "refused", label: "Refusés", statuses: ["refused"] },
  { key: "closed", label: "Clôturés", statuses: ["closed"] },
  { key: "all", label: "Tous", statuses: null },
]);

export const EMPTY_TAB_TEXT = Object.freeze({
  todo: "Aucun sujet n'attend votre vérification pour le moment.",
  to_modify: "Aucun sujet n'est en attente de correction par un enseignant.",
  validated: "Aucun sujet n'a encore été validé.",
  refused: "Aucun sujet n'a été refusé.",
  closed: "Aucun sujet n'a été clôturé.",
  all: "Aucun sujet n'a encore été soumis.",
});

// Message after each action + the word used in the API address
export const SUBJECT_ACTIONS = Object.freeze({
  start_review: {
    path: "start-review",
    success: "La vérification a commencé. Vous pouvez maintenant décider.",
  },
  request_changes: {
    path: "request-changes",
    success: "Des modifications ont été demandées à l'enseignant.",
  },
  validate: {
    path: "validate",
    success: "Le sujet est validé : il est publié et visible par les étudiants.",
  },
  refuse: {
    path: "refuse",
    success: "Le sujet a été refusé. L'enseignant en est informé avec votre motif.",
  },
  close: {
    path: "close",
    success: "Le sujet est clôturé : il n'est plus ouvert aux candidatures.",
  },
});

// Help text shown to the administrator, by status
export const ADMIN_STATUS_HELP = Object.freeze({
  submitted: "Ce sujet attend votre vérification. Prenez-le en charge pour pouvoir décider.",
  under_review: "Examinez la fiche, puis validez le sujet, demandez des modifications ou refusez-le.",
  to_modify: "En attente de la correction de l'enseignant. Il vous le soumettra à nouveau.",
  validated: "Publié : les étudiants peuvent consulter ce sujet et candidater.",
  refused: "Ce sujet a été refusé. Il ne compte plus dans le quota de l'enseignant.",
  closed: "Ce sujet n'est plus ouvert aux candidatures.",
});

// Windows that ask the administrator to write a reason
export const COMMENT_LIMITS = Object.freeze({ min: 10, max: 1000 });
export const COMMENT_DIALOGS = Object.freeze({
  request_changes: {
    title: "Demander des modifications",
    description: "L'enseignant pourra corriger son sujet puis le soumettre à nouveau.",
    label: "Modifications à apporter",
    hint: "Soyez précis : ce message sera lu par l'enseignant.",
    confirmLabel: "Envoyer la demande",
    tone: "primary",
  },
  refuse: {
    title: "Refuser ce sujet",
    description: "Le refus est définitif. L'enseignant retrouvera une place dans son quota.",
    label: "Motif du refus",
    hint: "Ce motif sera visible par l'enseignant.",
    confirmLabel: "Refuser le sujet",
    tone: "danger",
  },
});