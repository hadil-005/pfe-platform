// =====================================================
// frontend/src/config/catalogue.js
// Settings of the student catalogue.
// =====================================================

export const STUDENT_ROUTES = Object.freeze({
  catalogue: "/etudiant/catalogue",
  subject: (id) => `/etudiant/catalogue/${id}`,
});

// ---------- CONFIGURATION ----------
export const CATALOGUE_PAGE_SIZE = 12;  // subjects per page
export const SEARCH_MAX_LENGTH = 100;   // same limit as the backend
export const TECHNOLOGY_MAX_LENGTH = 60;
export const MAX_PAGE = 100000;         // same limit as the backend

export const SORT_OPTIONS = Object.freeze([
  { value: "title", label: "Ordre alphabétique" },
  { value: "recent", label: "Plus récents d'abord" },
]);
export const DEFAULT_SORT = "title";
// -----------------------------------
