// =====================================================
// backend/src/routes/adminArchive.routes.js
// GET /api/admin/archive   the archived PFE dossiers (administrator only)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { archiveQuerySchema } from "../validators/defense.validators.js";
import { listArchive } from "../services/defense.service.js";

const router = Router();

router.get("/", ...protect("defense:schedule"), validate(archiveQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await listArchive(req.valid.query)) });
});

export default router;