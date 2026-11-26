// =====================================================
// frontend/src/config/app.js
// General settings. CHANGE the institution name below.
// =====================================================

export const APP_CONFIG = Object.freeze({
  APP_NAME: "Gestion des PFE",
  INSTITUTION_NAME: "Nom de votre établissement", // <-- replace with your university's name
  ACADEMIC_YEAR: "2026-2027",
  MIN_PASSWORD_LENGTH: 10,  // must match the backend rule (backend/src/config/auth.js)
  MAX_PASSWORD_LENGTH: 128,
  HEALTH_CHECK_INTERVAL_MS: 30000, // the footer checks the server every 30 seconds
});

export const ROLE_LABELS = Object.freeze({
  admin: "Administrateur",
  teacher: "Enseignant",
  student: "Étudiant",
});