// =====================================================
// frontend/src/config/audit.js
// Texts of the audit log page.
// =====================================================

export const AUDIT_PAGE_SIZE = 25;
export const SEARCH_MAX_LENGTH = 100;

export const OUTCOME_OPTIONS = Object.freeze([
  { value: "", label: "Tous les résultats" },
  { value: "success", label: "Réussies" },
  { value: "failure", label: "Échecs" },
]);

// A friendly name for the actions we know. Any other action is shown as its code.
export const ACTION_LABELS = Object.freeze({
  "room.create": "Salle créée",
  "room.update": "Salle modifiée",
  "room.delete": "Salle supprimée",
  "timeslot.create": "Créneau créé",
  "timeslot.update": "Créneau modifié",
  "timeslot.delete": "Créneau supprimé",
  "jury.update": "Éligibilité au jury modifiée",
  "defense.schedule": "Soutenance programmée",
  "defense.update": "Soutenance modifiée",
  "defense.cancel": "Soutenance annulée",
  "defense.complete": "Soutenance marquée réalisée",
  "defense.report": "Dépôt du rapport de soutenance",
  "defense.report_deposit": "Rapport de soutenance déposé",
  "defense.archive": "Dossier archivé",
  "account.activation_sent": "Lien d'activation envoyé",
  "account.activation_bulk": "Liens d'activation envoyés",
  "document.upload": "Document déposé",
});

export const actionLabel = (action) => ACTION_LABELS[action] ?? action;