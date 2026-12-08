// =====================================================
// backend/src/routes/adminDossiers.routes.js
// The administrator's dossier tracking (admin only).
// GET  /api/admin/dossiers                         the tracking table
// POST /api/admin/dossiers/:assignmentId/remind    remind who must deposit
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import {
  adminDossiersQuerySchema, dossierParamsSchema,
} from "../validators/adminDossier.validators.js";
import { listDossiers, sendDossierReminder } from "../services/adminDossier.service.js";

const router = Router();

router.get(
  "/", ...protect("dossier:read-all"), validate(adminDossiersQuerySchema, "query"),
  async (req, res) => {
    res.json({ status: "ok", ...(await listDossiers(req.valid.query)) });
  }
);

router.post(
  "/:assignmentId/remind", ...protect("dossier:remind"), validate(dossierParamsSchema, "params"),
  async (req, res) => {
    const result = await sendDossierReminder({
      admin: req.user, assignmentId: req.valid.params.assignmentId, req,
    });
    res.json({ status: "ok", ...result });
  }
);

export default router;