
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
  // Authentication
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
  "Request origin not allowed.": "Requête refusée.",
  "Invalid CSRF token.": "Votre session n'est plus valide. Rechargez la page.",
    // Audit log
  "Invalid action.": "Action invalide.",

  // Validation (one message per field)
  "Invalid email.": "Adresse e-mail invalide.",
  "Invalid token.": "Ce lien est invalide ou a expiré.",
  "This password is too common.": "Ce mot de passe est trop courant. Choisissez-en un autre.",
  "Password too long.": "Le mot de passe est trop long.",

  // Subjects
  "Resource not found.": "Élément introuvable.",
  "Only a draft or a subject to modify can be edited.":
    "Seul un brouillon ou un sujet à modifier peut être modifié.",
  "Only a draft can be deleted.": "Seul un brouillon peut être supprimé.",
  "The subject was modified in the meantime. Reload and try again.":
    "Le sujet a été modifié entre-temps. Rechargez la page et réessayez.",
  "Add at least one technology or tool before submitting.":
    "Ajoutez au moins une technologie ou un outil avant de soumettre le sujet.",
  "A comment is required for this action.": "Un commentaire est obligatoire pour cette action.",
  "Comment too long.": "Le commentaire est trop long (1000 caractères maximum).",

  // Applications and assignments
  "You already have a definitive assignment.":
    "Vous avez déjà un projet affecté : vous ne pouvez plus candidater.",
  "This subject has no place left.": "Ce sujet n'a plus de place disponible.",
  "You have already applied to this subject.": "Vous avez déjà candidaté à ce sujet.",
  "Your application to this subject was refused.":
    "Votre candidature à ce sujet a été refusée : vous ne pouvez pas la renouveler.",
  "Only a pending application can be withdrawn.": "Seule une candidature en attente peut être retirée.",
  "Only a pending application can be accepted.": "Seule une candidature en attente peut être acceptée.",
  "Only a pending application can be refused.": "Seule une candidature en attente peut être refusée.",
  "The application was modified in the meantime. Reload and try again.":
    "La candidature a été modifiée entre-temps. Rechargez la page.",
  "This subject is no longer open.": "Ce sujet n'est plus ouvert.",
  "This application was already processed.": "Cette candidature a déjà été traitée.",
  "This student already has a definitive assignment.": "Cet étudiant est déjà affecté à un autre sujet.",
  "Motivation too long.": "La motivation est trop longue (1500 caractères maximum).",
  "Too many rows to export. Refine the filters.":
    "Trop de lignes à exporter. Affinez les filtres (formation, groupe...).",
     // Documents
  "You do not have a definitive assignment yet.": "Vous n'avez pas encore de projet affecté.",
  "The dossier is locked: a defense is already scheduled. Contact the administration.":
    "Le dossier est verrouillé : une soutenance est déjà programmée. Contactez l'administration.",
  "A document was already deposited and cannot be replaced.":
    "Ce document a déjà été déposé et ne peut pas être remplacé.",
  "The defense authorization must be deposited by your supervisor first.":
    "L'autorisation de soutenance doit d'abord être déposée par votre encadrant.",
  "The document was modified in the meantime. Reload and try again.":
    "Le document a été modifié entre-temps. Rechargez la page et réessayez.",
  "Another deposit of this document is in progress. Try again.":
    "Un autre dépôt de ce document est en cours. Réessayez dans un instant.",
  "No file received.": "Aucun fichier n'a été reçu.",
  "The file is empty.": "Le fichier est vide.",
  "File too large.": "Le fichier est trop volumineux.",
  "Only one file is accepted.": "Un seul fichier est accepté à la fois.",
  "Unexpected file field.": "Envoi invalide. Rechargez la page et réessayez.",
  "Malformed upload.": "L'envoi a été interrompu ou est invalide. Réessayez.",
  "This PDF file looks incomplete or corrupted.": "Ce fichier PDF semble incomplet ou corrompu.",
  "This PDF contains active content (scripts) and cannot be accepted.":
    "Ce PDF contient du contenu actif (scripts) et ne peut pas être accepté.",
  "The file was rejected by the antivirus scan.": "Le fichier a été refusé par l'analyse antivirus.",
  "The antivirus scan is unavailable. Please try again later.":
    "L'analyse antivirus est momentanément indisponible. Réessayez plus tard.",
  "This file failed its integrity check and cannot be delivered.":
    "Ce fichier a échoué au contrôle d'intégrité et ne peut pas être délivré. Prévenez l'administration.",
  "File not found.": "Fichier introuvable.",
  "Cancel the defense before deleting a document of this dossier.":
    "Annulez d'abord la soutenance avant de supprimer un document de ce dossier.",
  "Comment too short.": "Le commentaire est trop court.",
  "A reminder was already sent recently for this dossier.":
    "Un rappel a déjà été envoyé récemment pour ce dossier (un par jour).",
  "This dossier is already complete.": "Ce dossier est déjà complet.",
  "The person to remind has no active account.": "La personne à relancer n'a pas de compte actif.",
  // Defense resources
  "A room with this name already exists.": "Une salle porte déjà ce nom.",
  "This room is used by defenses. Deactivate it instead of deleting it.":
    "Cette salle est utilisée par des soutenances : désactivez-la au lieu de la supprimer.",
  "A time slot overlaps with this one.": "Ce créneau chevauche un créneau existant.",
  "This time slot is used by defenses. Deactivate it instead of deleting it.":
    "Ce créneau est utilisé par des soutenances : désactivez-le au lieu de le supprimer.",
  "The end time must be after the start time.": "L'heure de fin doit être après l'heure de début.",
  "A president must be eligible as a jury member.":
    "Un président de jury doit aussi pouvoir être membre de jury.",
  "Invalid time (use HH:MM).": "Heure invalide (format HH:MM).",
   // Defenses
  "Scheduling conflict.": "Conflit de planning : certaines ressources ne sont pas disponibles (voir le détail ci-dessous).",
  "This student already has a scheduled defense.": "Cet étudiant a déjà une soutenance programmée.",
  "The dossier is incomplete: the three mandatory documents must be deposited before scheduling.":
    "Le dossier est incomplet : les trois documents obligatoires doivent être déposés avant la programmation.",
  "The defense date cannot be in the past.": "La date de soutenance ne peut pas être dans le passé.",
  "The defense date is too far in the future.": "La date de soutenance est trop éloignée.",
  "Defenses cannot be scheduled on this day of the week.":
    "Les soutenances ne peuvent pas être programmées ce jour de la semaine.",
  "This room is not available.": "Cette salle n'est pas disponible.",
  "This time slot is not available.": "Ce créneau n'est pas disponible.",
  "The president must be one of the jury members.": "Le président doit faire partie des membres du jury.",
  "A jury member was not found.": "Un membre du jury est introuvable.",
  "A selected teacher is not authorized to sit on a jury.":
    "Un des enseignants choisis n'est pas autorisé à siéger dans un jury.",
  "The selected president is not authorized to preside a jury.":
    "L'enseignant choisi n'est pas autorisé à présider un jury.",
  "The supervisor cannot be a member of the jury of his own student.":
    "L'encadrant ne peut pas faire partie du jury de son propre étudiant.",
  "The supervisor must be a member of the jury.": "L'encadrant doit faire partie du jury.",
  "Only a scheduled defense can be modified.": "Seule une soutenance programmée peut être modifiée.",
  "Only a scheduled defense can be cancelled.": "Seule une soutenance programmée peut être annulée.",
  "The defense was modified in the meantime. Reload and try again.":
    "La soutenance a été modifiée entre-temps. Rechargez la page et réessayez.",
  "Invalid date.": "Date invalide.",
  "Jury members must be different.": "Les membres du jury doivent être différents.",
  "Notes too long.": "Les remarques sont trop longues (1000 caractères maximum).",
  "The start date must not be after the end date.": "La date de début ne peut pas être après la date de fin.",
    // Life of the defense
  "The defense has not taken place yet.": "La soutenance n'a pas encore eu lieu.",
  "The defense has not taken place yet: the report cannot be deposited.":
    "La soutenance n'a pas encore eu lieu : le rapport ne peut pas être déposé.",
  "This dossier is archived: the report can no longer be changed.":
    "Ce dossier est archivé : le rapport ne peut plus être modifié.",
  "Only a scheduled defense can be marked as completed.":
    "Seule une soutenance programmée peut être marquée comme réalisée.",
  "Only a defense whose report is deposited can be archived.":
    "Seule une soutenance dont le rapport est déposé peut être archivée.",
  "This dossier is already archived.": "Ce dossier est déjà archivé.",
   // Accounts
  "You cannot change the status of your own account.":
    "Vous ne pouvez pas modifier le statut de votre propre compte.",
  "User not found.": "Utilisateur introuvable.",
  "Only a pending account can receive an activation link.":
    "Seul un compte en attente d'activation peut recevoir un lien d'activation.",
  "An activation link was sent recently. Wait a few minutes.":
    "Un lien d'activation a été envoyé récemment. Patientez quelques minutes.",
};





// Messages that contain a changing part (a number, a field name...)
const PATTERN_MESSAGES = [
  [/jury must have \d+ (different teachers|members)/i, "Le jury doit comporter 3 enseignants différents."],
  [/hours cannot be changed/i, "Ce créneau est utilisé par des soutenances : ses horaires ne peuvent plus être modifiés. Créez un nouveau créneau."],
  [/unsupported file type/i, "Format non accepté : seuls les fichiers PDF sont acceptés."],
  [/maximum of \d+ versions/i, "Ce document a atteint le nombre maximal de versions. Contactez l'administration."],
  [/at most \d+ subjects at the same time/i, "Vous avez atteint le nombre maximal de candidatures actives. Retirez-en une avant d'en déposer une nouvelle."],
  [/maximum of \d+ subjects/i, "Vous avez déjà atteint le nombre maximal de sujets pour cette année universitaire."],
  [/not allowed on a subject with the status/i, "Cette action n'est pas possible dans l'état actuel du sujet."],
  [/is too short/i, "Un des champs est trop court. Vérifiez le formulaire."],
  [/too long/i, "Un des champs est trop long. Vérifiez le formulaire."],
  [/at least \d+ characters/i, "Le mot de passe est trop court."],
 
];

// When the message is unknown, we fall back on the HTTP status
const STATUS_MESSAGES = {
  0: "Impossible de joindre le serveur. Vérifiez votre connexion.",
  400: "Les informations saisies sont invalides. Vérifiez le formulaire.",
  401: "Veuillez vous connecter.",
  403: "Vous n'avez pas l'autorisation d'effectuer cette action.",
  404: "Élément introuvable.",
  409: "Cette opération est en conflit avec l'état actuel des données. Rechargez la page.",
  413: "Le contenu envoyé est trop volumineux.",
  429: "Trop de demandes. Réessayez dans quelques minutes.",
  500: "Erreur du serveur. Veuillez réessayer plus tard.",
  503: "Service momentanément indisponible. Veuillez réessayer plus tard.",
  415: "Format de fichier non accepté : seuls les fichiers PDF sont acceptés.",
  422: "Le fichier n'a pas pu être accepté.",
};
// -----------------------------------

function lookup(message) {
  if (!message) return undefined;
  if (KNOWN_MESSAGES[message]) return KNOWN_MESSAGES[message];
  return PATTERN_MESSAGES.find(([pattern]) => pattern.test(message))?.[1];
}

export function toFrenchMessage(error) {
  if (!(error instanceof ApiError)) return GENERIC_MESSAGE;

  // Validation error: use the first field message if we know it
  const fieldMessage = error.status === 400 ? lookup(error.fieldErrors?.[0]?.message) : undefined;

  return fieldMessage ?? lookup(error.message) ?? STATUS_MESSAGES[error.status] ?? GENERIC_MESSAGE;
}
