// =====================================================
// backend/src/routes/defenseReport.routes.js
// POST /api/defenses/:id/report   deposit or replace the defense report
//      (multipart, field "file", PDF)
// Allowed: an administrator, or the PRESIDENT of this defense's jury.
// ORDER: protect -> uploadLimiter -> validate -> gate -> receiveFile -> handler
// The gate checks the rights and the state BEFORE the file is read.
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { uploadLimiter } from "../middleware/security.js";
import { receiveFile } from "../middleware/upload.js";
import { idParamSchema } from "../validators/common.js";
import { prepareReportDeposit, finalizeReportDeposit } from "../services/defense.service.js";
import { storeDocumentVersion } from "../services/documentUpload.service.js";

const router = Router();

async function reportGate(req, res, next) {
  req.docContext = await prepareReportDeposit({ user: req.user, defenseId: req.valid.params.id, req });
  next();
}

router.post(
  "/:id/report",
  ...protect("document:upload-defense-report"),
  uploadLimiter,
  validate(idParamSchema, "params"),
  reportGate,
  receiveFile(),
  async (req, res) => {
    const { defense, document } = req.docContext;
    // Upload pipeline of Day 17 + versions of Day 18
    const saved = await storeDocumentVersion({ context: req.docContext, file: req.file, user: req.user, req });
    await finalizeReportDeposit({ defense, user: req.user, saved, replaced: Boolean(document), req });
    res.status(201).json({
      status: "ok",
      report: { id: String(saved._id), currentVersion: saved.currentVersion },
    });
  }
);

export default router;