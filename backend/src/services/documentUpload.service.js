
// =====================================================
// backend/src/services/documentUpload.service.js
// Depositing a document (first version or replacement) and deleting it.
// =====================================================

import { DOCUMENT_RULES } from "../config/documents.js";
import { DOCUMENT_TYPE } from "../config/constants.js";

import { DocumentFile, Defense } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { computeUploadState, isDefenseScheduled } from "./dossier.service.js";
import { deleteFile } from "./fileStorage.service.js";
import { processUpload } from "./upload.service.js";
import {
  notifyDocumentDeposited,
  notifyDocumentRemoved,
} from "./notificationEvents.service.js";

// ---------- CONFIGURATION ----------
const BLOCKED_MESSAGES = {
  locked: "The dossier is locked: a defense is already scheduled. Contact the administration.",
  already_deposited: "A document was already deposited and cannot be replaced.",
  max_versions: `This document reached its maximum of ${DOCUMENT_RULES.MAX_VERSIONS} versions.`,
  authorization_missing: "The defense authorization must be deposited by your supervisor first.",
};
// -----------------------------------

// Step 1: can this person deposit this document now? Throws if not.
export async function buildUploadContext({ user, assignment, type, req }) {
  const [documents, locked] = await Promise.all([
    DocumentFile.find({ assignment: assignment._id }),
    isDefenseScheduled(assignment._id),
  ]);

  const document = documents.find((item) => item.type === type) ?? null;

  const state = computeUploadState({ type, document, documents, locked });
  if (!state.allowed) {
    await logAudit({
      req, actor: user, action: "document.upload", outcome: "failure",
      resourceType: "assignment", resourceId: assignment._id,
      details: { type, reason: state.reason },
    });
    throw new AppError(BLOCKED_MESSAGES[state.reason], 409);
  }

  return { assignment, type, document };
}

// Step 2: validate the file, store it, record the version
export async function storeDocumentVersion({ context, file, user, req }) {
  const { assignment, type, document } = context;
  const audit = (outcome, details) =>
    logAudit({
      req, actor: user, action: "document.upload", outcome,
      resourceType: "assignment", resourceId: assignment._id,
      details: { type, ...details },
    });

  // The dossier may have been locked while the file was arriving.
  // The defense report is deposited WHILE the defense exists: the lock does not apply to it.
  if (type !== DOCUMENT_TYPE.DEFENSE_REPORT && (await isDefenseScheduled(assignment._id))) {
    await audit("failure", { reason: "locked" });
    throw new AppError(BLOCKED_MESSAGES.locked, 409);
  }

  // Upload pipeline: real type, PDF checks, antivirus, SHA-256, random name, private storage
  let upload;
  try {
    upload = await processUpload(file);
  } catch (error) {
    await audit("failure", { reason: error.reason ?? "rejected" });
    throw error;
  }

  const entry = {
    versionNumber: (document?.currentVersion ?? 0) + 1,
    storedFileName: upload.storedName,
    originalFileName: upload.originalName,
    mimeType: upload.mimeType,
    sizeBytes: upload.sizeBytes,
    sha256: upload.sha256,
    uploadedBy: user._id,
    uploadedAt: new Date(),
  };

  try {
    let saved;

    if (!document) {
      saved = await DocumentFile.create({
        assignment: assignment._id,
        student: assignment.student,
        subject: assignment.subject,
        supervisor: assignment.teacher,
        type,
        versions: [entry],
        currentVersion: 1,
        ...(context.defenseId ? { defense: context.defenseId } : {}),
      });
    } else {
      // Only if nobody added a version in the meantime
      saved = await DocumentFile.findOneAndUpdate(
        { _id: document._id, currentVersion: document.currentVersion },
        { $push: { versions: entry }, $set: { currentVersion: entry.versionNumber } },
        { new: true, runValidators: true }
      );

      if (!saved) {
        throw new AppError("The document was modified in the meantime. Reload and try again.", 409);
      }
    }

    await audit("success", {
      version: entry.versionNumber,
      sizeBytes: entry.sizeBytes,
      replaced: Boolean(document),
    });

    if (type !== DOCUMENT_TYPE.DEFENSE_REPORT) {
      await notifyDocumentDeposited({
        assignment,
        type,
        replaced: Boolean(document),
      });
    }

    return saved;
  } catch (error) {
    // The file was written but not recorded: remove it (no orphan file)
    await deleteFile(upload.storedName).catch((cleanupError) =>
      console.error("[DOCUMENT] Could not remove an orphan file:", cleanupError.message)
    );

    if (error.code === 11000) {
      throw new AppError("Another deposit of this document is in progress. Try again.", 409);
    }

    throw error;
  }
}

// Administrator: removes a document and all its versions (reason required, audited)
export async function deleteDocument({ admin, documentId, comment, req }) {
  const document = await DocumentFile.findById(documentId);
  if (!document) throw new AppError("Resource not found.", 404);
 const defense = await Defense.findOne({
  assignment: document.assignment,
})
  .select("archivedAt")
  .lean();

if (defense?.archivedAt) {
  await logAudit({
    req, actor: admin, action: "document.delete", outcome: "failure",
    resourceType: "document", resourceId: document._id,
    details: { reason: "archived" },
  });

  throw new AppError("The dossier is archived and read-only.", 409);
}
if (defense) {
  await logAudit({
    req, actor: admin, action: "document.delete", outcome: "failure",
    resourceType: "document", resourceId: document._id,
    details: { reason: "archived" },
  });

  throw new AppError("The dossier is archived and read-only.", 409);
}

  if (document.type !== DOCUMENT_TYPE.DEFENSE_REPORT && (await isDefenseScheduled(document.assignment))) {
    await logAudit({
      req, actor: admin, action: "document.delete", outcome: "failure",
      resourceType: "document", resourceId: document._id, details: { reason: "locked" },
    });

    throw new AppError("Cancel the defense before deleting a document of this dossier.", 409);
  }

  await DocumentFile.deleteOne({ _id: document._id });

  for (const version of document.versions) {
    await deleteFile(version.storedFileName).catch((error) =>
      console.error("[DOCUMENT] Could not remove a file:", error.message)
    );
  }

  await logAudit({
    req, actor: admin, action: "document.delete", outcome: "success",
    resourceType: "document", resourceId: document._id,
    details: { type: document.type, versions: document.versions.length, comment },
  });

  await notifyDocumentRemoved({ document });
}
