// =====================================================
// backend/src/routes/teacherAssignments.routes.js
// GET /api/teacher/assignments   the students assigned to MY subjects
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { assignmentsQuerySchema } from "../validators/teacherApplication.validators.js";
import { listSupervisedAssignments } from "../services/teacherApplication.service.js";

const router = Router();

router.get(
  "/", ...protect("assignment:read-supervised"), validate(assignmentsQuerySchema, "query"),
  async (req, res) => {
    res.json({ status: "ok", ...(await listSupervisedAssignments(req.user, req.valid.query)) });
  }
);

export default router;