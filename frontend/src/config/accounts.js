// =====================================================
// frontend/src/config/accounts.js
// Settings of the accounts page.
// =====================================================

export const ACCOUNT_PAGE_SIZE = 20;
export const SEARCH_MAX_LENGTH = 100;

// tone = color of the badge: neutral | primary | success | warning | danger
export const ACCOUNT_STATUS_INFO = Object.freeze({
  active: { label: "Actif", tone: "success" },
  pending: { label: "En attente d'activation", tone: "warning" },
  disabled: { label: "Désactivé", tone: "danger" },
});

// Status tabs (key "" = all)
export const ACCOUNT_TABS = Object.freeze([
  { key: "", label: "Tous" },
  { key: "active", label: "Actifs" },
  { key: "pending", label: "En attente" },
  { key: "disabled", label: "Désactivés" },
]);

export const ROLE_FILTER_OPTIONS = Object.freeze([
  { value: "", label: "Tous les rôles" },
  { value: "admin", label: "Administrateurs" },
  { value: "teacher", label: "Enseignants" },
  { value: "student", label: "Étudiants" },
]);