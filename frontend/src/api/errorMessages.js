// =====================================================
// frontend/src/api/errorMessages.js
// Turns any error into a SAFE message in French.
// The backend's English text is only used as a lookup key,
// it is never shown to the user.
// =====================================================

import { ApiError } from "./client.js";

// ---------- CONFIGURATION ----------
const GENERIC_MESSAGE = "Une erreur est survenue. Veuillez réessayer.";

// Exact backend message -> message shown to the user
const KNOWN_MESSAGES = {
  "Invalid email or password.": "E-mail ou mot de passe incorrect.",
  "Too many failed attempts. Please try again later.":
    "Trop de tentatives échouées. Réessayez dans quelques minutes.",
  "Too many requests. Please try again later.":
    "Trop de demandes. Réessayez dans quelques minutes.",
  "This account is not activated yet.":
    "Ce compte n'est pas encore activé. Utilisez « Première connexion » pour l'activer.",
  "This account has been disabled. Contact the administration.":
    "Ce compte a été désactivé. Contactez l'administration.",
  "This link is invalid or has expired.": "Ce lien est invalide ou a expiré.",
  "The password must not contain your email name.":
    "Le mot de passe ne doit pas contenir la partie de votre e-mail située avant le @.",
  "Session expired. Please log in again.": "Votre session a expiré. Veuillez vous reconnecter.",
  "Authentication required.": "Veuillez vous connecter.",
  "You do not have permission to perform this action.":
    "Vous n'avez pas l'autorisation d'effectuer cette action.",

  // Validation messages (one per field)
  "Invalid email.": "Adresse e-mail invalide.",
  "Invalid token.": "Ce lien est invalide ou a expiré.",
  "This password is too common.": "Ce mot de passe est trop courant. Choisissez-en un autre.",
  "Password too long.": "Le mot de passe est trop long.",
};

// When the message is unknown, we fall back on the HTTP status
const STATUS_MESSAGES = {
  0: "Impossible de joindre le serveur. Vérifiez votre connexion.",
  400: "Les informations saisies sont invalides. Vérifiez le formulaire.",
  401: "Veuillez vous connecter.",
  403: "Vous n'avez pas l'autorisation d'effectuer cette action.",
  404: "Élément introuvable.",
  409: "Cette opération est en conflit avec des données existantes.",
  413: "Le contenu envoyé est trop volumineux.",
  429: "Trop de demandes. Réessayez dans quelques minutes.",
  500: "Erreur du serveur. Veuillez réessayer plus tard.",
  503: "Service momentanément indisponible. Veuillez réessayer plus tard.",
};
// -----------------------------------

export function toFrenchMessage(error) {
  if (!(error instanceof ApiError)) return GENERIC_MESSAGE;

  // Validation error: use the first field message if we know it
  const firstFieldMessage = error.fieldErrors?.[0]?.message;
  if (error.status === 400 && firstFieldMessage) {
    if (KNOWN_MESSAGES[firstFieldMessage]) return KNOWN_MESSAGES[firstFieldMessage];
    if (/at least \d+ characters/.test(firstFieldMessage)) {
      return "Le mot de passe est trop court.";
    }
  }

  return KNOWN_MESSAGES[error.message] ?? STATUS_MESSAGES[error.status] ?? GENERIC_MESSAGE;
}