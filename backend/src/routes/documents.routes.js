// =====================================================
// backend/src/routes/documents.routes.js
// GET /api/documents/:id/download[?version=N]
// Delivers a document to a person who is allowed to read it. For anyone
// else the answer is 404: the existence of the document is not revealed.
// =====================================================

import { Router } from "express";
import { DOCUMENT_INFO, DOCUMENT_RULES } from "../config/documents.js";
import { DocumentFile } from "../models/index.js";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import { downloadQuerySchema } from "../validators/document.validators.js";
import { canReadDocument } from "../services/documentAccess.service.js";
import { sendStoredFile, verifyStoredFile } from "../services/fileStorage.service.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { buildDownloadName } from "../utils/fileNames.js";

const router = Router();

router.get(
  "/:id/download",
  ...protect("document:read"),
  validate(idParamSchema, "params"),
  validate(downloadQuerySchema, "query"),
  async (req, res) => {
    const audit = (outcome, details, document) =>
      logAudit({
        req, actor: req.user, action: "document.download", outcome,
        resourceType: "document", resourceId: document?._id ?? req.valid.params.id, details,
      });

    const document = await DocumentFile.findById(req.valid.params.id).populate("student", "studentNumber");

    // Missing or not allowed: the same answer
    if (!document || !(await canReadDocument(req.user, document))) {
      await audit("failure", { reason: "not_found_or_denied" });
      throw new AppError("Resource not found.", 404);
    }

    const versionNumber = req.valid.query.version ?? document.currentVersion;
    const version = document.versions.find((item) => item.versionNumber === versionNumber);
    if (!version) {
      await audit("failure", { reason: "version_not_found" }, document);
      throw new AppError("Resource not found.", 404);
    }

    // The file on the disk must still be the one that was uploaded
    if (DOCUMENT_RULES.VERIFY_INTEGRITY_ON_DOWNLOAD) {
      const intact = await verifyStoredFile(version.storedFileName, version.sha256);
      if (!intact) {
        console.error(`[DOCUMENT] INTEGRITY FAILURE: document ${document._id} version ${versionNumber}`);
        await audit("failure", { reason: "integrity_failure", type: document.type }, document);
        throw new AppError("This file failed its integrity check and cannot be delivered.", 500);
      }
    }

    await audit("success", { type: document.type, version: versionNumber }, document);

    const extension = version.storedFileName.split(".").pop();
    await sendStoredFile(res, {
      storedName: version.storedFileName,
      downloadName: buildDownloadName(
        [DOCUMENT_INFO[document.type].slug, document.student?.studentNumber ?? "", `v${versionNumber}`],
        extension
      ),
      mime: version.mimeType,
    });
  }
);

export default router;