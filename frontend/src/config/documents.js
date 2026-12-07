// =====================================================
// frontend/src/config/documents.js
// Texts and settings of the document pages.
// =====================================================

// The three mandatory documents, in process order.
// fileSlug: ASCII word used in the name of the saved file.
export const DOCUMENT_TYPES = Object.freeze({
  defense_authorization: {
    label: "Autorisation de soutenance",
    fileSlug: "autorisation-soutenance",
    description: "Document par lequel l'encadrant autorise la soutenance de l'étudiant.",
  },
  final_thesis: {
    label: "Mémoire final",
    fileSlug: "memoire-final",
    description: "La version finale du mémoire de PFE, au format PDF.",
  },
  plagiarism_report: {
    label: "Rapport de plagiat",
    fileSlug: "rapport-plagiat",
    description: "Le rapport de plagiat correspondant au travail réalisé, au format PDF.",
  },
});

// Checks made BEFORE sending, only to catch mistakes early.
// The backend checks the real content again (this is not security).
// MAX_MB must match MAX_UPLOAD_MB in backend/.env (25 by default).
export const CLIENT_UPLOAD = Object.freeze({
  MAX_MB: 25,
  ACCEPT: "application/pdf,.pdf",
  EXTENSION: ".pdf",
});

// Why a deposit is blocked right now (reason sent by the API)
export const BLOCKED_REASONS = Object.freeze({
  locked:
    "Le dossier est verrouillé : une soutenance est programmée. Contactez l'administration pour toute modification.",
  authorization_missing:
    "Votre encadrant doit d'abord déposer l'autorisation de soutenance. Vous pourrez ensuite déposer ce document.",
  max_versions:
    "Le nombre maximal de versions de ce document est atteint. Contactez l'administration.",
  already_deposited: "Ce document a déjà été déposé et ne peut pas être remplacé.",
});