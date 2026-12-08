// =====================================================
// frontend/src/config/adminDossiers.js
// Settings of the administrator's dossier tracking page.
// =====================================================

export const DOSSIER_PAGE_SIZE = 20;
export const SEARCH_MAX_LENGTH = 100;

// Status tabs (key "" = all). summaryKey: counter sent by the API
export const DOSSIER_TABS = Object.freeze([
  { key: "", label: "Tous", summaryKey: "total" },
  { key: "incomplete", label: "Incomplets", summaryKey: "incomplete" },
  { key: "complete", label: "Complets", summaryKey: "complete" },
]);

// "Who has not deposited...?"
export const MISSING_OPTIONS = Object.freeze([
  { value: "", label: "Tous les dossiers" },
  { value: "defense_authorization", label: "Autorisation manquante" },
  { value: "final_thesis", label: "Mémoire manquant" },
  { value: "plagiarism_report", label: "Rapport de plagiat manquant" },
]);

// Reason required to remove a document (same limits as the backend)
export const DELETE_COMMENT_LIMITS = Object.freeze({ min: 10, max: 1000 });