// =====================================================
// backend/src/routes/teacherApplications.routes.js
// Applications received for a teacher's own subjects.
// GET  /api/teacher/applications               list (+ counts, + places per subject)
// POST /api/teacher/applications/:id/accept    accept = assign the student
// POST /api/teacher/applications/:id/refuse    refuse
//      body (both): { "comment": "..." } optional
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import {
  teacherApplicationsQuerySchema, decisionBodySchema,
} from "../validators/teacherApplication.validators.js";
import {
  listTeacherApplications, acceptApplication, refuseApplication, toTeacherApplicationView,
} from "../services/teacherApplication.service.js";

const router = Router();

router.get(
  "/", ...protect("application:review"), validate(teacherApplicationsQuerySchema, "query"),
  async (req, res) => {
    res.json({ status: "ok", ...(await listTeacherApplications(req.user, req.valid.query)) });
  }
);

router.post(
  "/:id/accept", ...protect("assignment:create"),
  validate(idParamSchema, "params"), validate(decisionBodySchema),
  async (req, res) => {
    const application = await acceptApplication(req.user, req.valid.params.id, req.valid.body, req);
    res.json({ status: "ok", application: toTeacherApplicationView(application) });
  }
);

router.post(
  "/:id/refuse", ...protect("application:review"),
  validate(idParamSchema, "params"), validate(decisionBodySchema),
  async (req, res) => {
    const application = await refuseApplication(req.user, req.valid.params.id, req.valid.body, req);
    res.json({ status: "ok", application: toTeacherApplicationView(application) });
  }
);

export default router;






