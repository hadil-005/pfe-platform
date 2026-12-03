// =====================================================
// backend/src/routes/studentAssignment.routes.js
// GET /api/student/assignment   my project (or null)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { getStudentAssignment } from "../services/studentAssignment.service.js";

const router = Router();

router.get("/", ...protect("assignment:read-own"), async (req, res) => {
  res.json({ status: "ok", assignment: await getStudentAssignment(req.user) });
});

export default router;