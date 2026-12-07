// =====================================================
// backend/src/services/dossier.service.js
// The state of a dossier: which documents are there, which one is missing,
// who may deposit what right now, and whether the dossier is complete.
// computeUploadState() is the SINGLE place where the deposit rules live:
// the upload routes AND the screens use it, so they can never disagree.
// =====================================================

import { RULES, ASSIGNMENT_STATUS, DOCUMENT_TYPE } from "../config/constants.js";
import { DOCUMENT_INFO, REQUIRED_DOCUMENT_TYPES, DOCUMENT_RULES } from "../config/documents.js";
import { Assignment, DocumentFile, Defense } from "../models/index.js";

const YEAR = RULES.CURRENT_ACADEMIC_YEAR;

export async function getActiveAssignmentOfStudent(user) {
  const studentId = user.student?._id ?? user.student;
  return Assignment.findOne({ student: studentId, academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE });
}

// A defense is scheduled (and not cancelled) for this assignment
export async function isDefenseScheduled(assignmentId) {
  return Boolean(await Defense.exists({ assignment: assignmentId, active: true }));
}

// Can this document be deposited (or replaced) right now?
// Returns { allowed, reason } where reason is one of:
// locked | already_deposited | max_versions | authorization_missing
export function computeUploadState({ type, document, documents, locked }) {
  if (DOCUMENT_RULES.LOCK_WHEN_DEFENSE_SCHEDULED && locked) {
    return { allowed: false, reason: "locked" };
  }
  if (document && !DOCUMENT_RULES.ALLOW_REPLACEMENT) {
    return { allowed: false, reason: "already_deposited" };
  }
  if (document && document.versions.length >= DOCUMENT_RULES.MAX_VERSIONS) {
    return { allowed: false, reason: "max_versions" };
  }

  const isStudentDocument = DOCUMENT_INFO[type].uploader === "student";
  const hasAuthorization = documents.some(
    (item) => item.type === DOCUMENT_TYPE.DEFENSE_AUTHORIZATION && item.versions.length > 0
  );
  if (
    isStudentDocument &&
    DOCUMENT_RULES.REQUIRE_AUTHORIZATION_BEFORE_STUDENT_UPLOADS &&
    !hasAuthorization
  ) {
    return { allowed: false, reason: "authorization_missing" };
  }
  return { allowed: true, reason: null };
}

// What a user sees about one document: an explicit whitelist
// (the stored file name never leaves the server). Versions: newest first.
function toDocumentView(document) {
  const versions = [...document.versions]
    .sort((a, b) => b.versionNumber - a.versionNumber)
    .map((version) => ({
      versionNumber: version.versionNumber,
      originalName: version.originalFileName ?? "document",
      sizeBytes: version.sizeBytes,
      sha256: version.sha256,
      uploadedAt: version.uploadedAt,
      uploadedByRole: version.uploadedBy?.role ?? null,
    }));
  return { id: String(document._id), currentVersion: document.currentVersion, versions };
}

// The complete dossier of an assignment, as seen by a student or by a teacher
// (viewer decides which documents the person may deposit)
export async function buildDossier(assignment, { viewer }) {
  const [documents, locked] = await Promise.all([
    DocumentFile.find({ assignment: assignment._id }).populate("versions.uploadedBy", "role"),
    isDefenseScheduled(assignment._id),
  ]);
  const byType = new Map(documents.map((item) => [item.type, item]));

  const items = REQUIRED_DOCUMENT_TYPES.map((type) => {
    const document = byType.get(type) ?? null;
    const mine = DOCUMENT_INFO[type].uploader === viewer;
    return {
      type,
      uploader: DOCUMENT_INFO[type].uploader,
      status: document ? "present" : "missing",
      upload: mine
        ? computeUploadState({ type, document, documents, locked })
        : { allowed: false, reason: "not_your_document" },
      document: document ? toDocumentView(document) : null,
    };
  });

  const missing = items.filter((item) => item.status === "missing").map((item) => item.type);
  return { complete: missing.length === 0, missing, locked, items };
}

// Used by the defense scheduling (Day 22): are the three documents there?
export async function isDossierComplete(assignmentId) {
  const present = await DocumentFile.distinct("type", { assignment: assignmentId });
  return REQUIRED_DOCUMENT_TYPES.every((type) => present.includes(type));
}