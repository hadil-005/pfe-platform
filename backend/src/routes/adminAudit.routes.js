// =====================================================
// backend/src/routes/adminAudit.routes.js
// GET /api/admin/audit/events   the audit log (administrator only, read-only)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { auditQuerySchema } from "../validators/audit.validators.js";
import { listAuditEvents } from "../services/audit.service.js";

const router = Router();

router.get("/events", ...protect("audit:view"), validate(auditQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await listAuditEvents(req.valid.query)) });
});

export default router;