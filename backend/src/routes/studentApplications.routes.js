// =====================================================
// backend/src/routes/studentApplications.routes.js
// A student's own applications.
// GET  /api/student/applications              list + quota
// POST /api/student/applications              apply { subjectId, motivation? }
// POST /api/student/applications/:id/withdraw withdraw a pending application
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import { createApplicationSchema } from "../validators/application.validators.js";
import {
  listStudentApplications, createApplication, withdrawApplication, toStudentApplicationView,
} from "../services/application.service.js";

const router = Router();

router.get("/", ...protect("application:read-own"), async (req, res) => {
  res.json({ status: "ok", ...(await listStudentApplications(req.user)) });
});

router.post("/", ...protect("application:create"), validate(createApplicationSchema), async (req, res) => {
  const application = await createApplication(req.user, req.valid.body, req);
  res.status(201).json({ status: "ok", application: toStudentApplicationView(application) });
});

router.post(
  "/:id/withdraw", ...protect("application:withdraw"), validate(idParamSchema, "params"),
  async (req, res) => {
    const application = await withdrawApplication(req.user, req.valid.params.id, req);
    res.json({ status: "ok", application: toStudentApplicationView(application) });
  }
);

export default router;