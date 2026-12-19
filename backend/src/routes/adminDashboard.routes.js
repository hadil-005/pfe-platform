// =====================================================
// backend/src/routes/adminDashboard.routes.js
// GET /api/admin/dashboard   all the indicators (administrator only)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { getDashboard } from "../services/dashboard.service.js";

const router = Router();

router.get("/", ...protect("dashboard:view"), async (req, res) => {
  res.json({ status: "ok", ...(await getDashboard()) });
});

export default router;