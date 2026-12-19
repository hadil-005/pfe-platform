// =====================================================
// frontend/src/config/defenses.js
// Texts and settings of the defense pages.
// =====================================================

export const ADMIN_DEFENSE_ROUTES = Object.freeze({
  list: "/admin/soutenances",
  create: "/admin/soutenances/nouvelle",
  edit: (id) => `/admin/soutenances/${id}/modifier`,
});

export const DEFENSE_PAGE_SIZE = 15;
export const SEARCH_MAX_LENGTH = 100;
export const NOTES_MAX_LENGTH = 1000;

// tone = color of the badge: neutral | primary | success | warning | danger
export const DEFENSE_STATUS_INFO = Object.freeze({
  scheduled: { label: "Programmée", tone: "primary" },
  completed: { label: "Réalisée", tone: "success" },
  report_deposited: { label: "Rapport déposé", tone: "success" },
  cancelled: { label: "Annulée", tone: "neutral" },
});

// Status tabs of the planning (key "" = all)
export const DEFENSE_TABS = Object.freeze([
  { key: "", label: "Toutes" },
  { key: "scheduled", label: "Programmées" },
  { key: "completed", label: "Réalisées" },
  { key: "report_deposited", label: "Rapport déposé" },
  { key: "cancelled", label: "Annulées" },
]);

export const JURY_ROLE_LABELS = Object.freeze({ president: "Président", member: "Membre" });
export const TEACHER_ROLE_LABELS = Object.freeze({
  supervisor: "Encadrant",
  president: "Président du jury",
  member: "Membre du jury",
});
// ---------- Archive and report ----------
export const ARCHIVE_PAGE = "/admin/archives";
export const ARCHIVE_PAGE_SIZE = 15;
// The four documents of an archived dossier, in process order
export const ARCHIVE_DOCUMENTS = Object.freeze([
  { type: "defense_authorization", label: "Autorisation" },
  { type: "final_thesis", label: "Mémoire" },
  { type: "plagiarism_report", label: "Plagiat" },
  { type: "defense_report", label: "Rapport de soutenance" },
]);