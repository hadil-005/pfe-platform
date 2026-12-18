// =====================================================
// backend/src/routes/studentDefense.routes.js
// GET /api/student/defense   my defense (or null)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { getStudentDefense } from "../services/defense.service.js";

const router = Router();

router.get("/", ...protect("defense:read-own"), async (req, res) => {
  res.json({ status: "ok", defense: await getStudentDefense(req.user) });
});

export default router;