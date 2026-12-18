// =====================================================
// backend/src/routes/teacherDefenses.routes.js
// GET /api/teacher/defenses   the defenses I am involved in
//     (as supervisor, jury member or president), with my role(s)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { listTeacherDefenses } from "../services/defense.service.js";

const router = Router();

router.get("/", ...protect("defense:read-involved"), async (req, res) => {
  res.json({ status: "ok", items: await listTeacherDefenses(req.user) });
});

export default router;