// =====================================================
// backend/src/routes/admin.routes.js
// Administrator routes. Every route uses protect("permission").
// POST  /api/admin/accounts/provision
// GET   /api/admin/users
// PATCH /api/admin/users/:id/status
// GET   /api/admin/audit-logs
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import { sendActivationByAdmin, sendActivationToAllPending } from "../services/credentials.service.js";
import {
  listUsersQuerySchema, setStatusSchema, auditQuerySchema,
} from "../validators/admin.validators.js";
import {
  provisionAccounts, setUserStatus, listUsers, listAuditLogs, toAdminUserView,
} from "../services/admin.service.js";

const router = Router();

router.post("/accounts/provision", ...protect("account:provision"), async (req, res) => {
  const created = await provisionAccounts(req.user, req);
  res.json({ status: "ok", created });
});

router.get("/users", ...protect("account:list"), validate(listUsersQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await listUsers(req.valid.query)) });
});

router.patch(
  "/users/:id/status",
  ...protect("account:set-status"),
  validate(idParamSchema, "params"),
  validate(setStatusSchema),
  async (req, res) => {
    const user = await setUserStatus(req.user, req.valid.params.id, req.valid.body.status, req);
    res.json({ status: "ok", user: toAdminUserView(user) });
  }
);
// Activation links sent by the administrator
router.post("/users/send-activation", ...protect("account:provision"), async (req, res) => {
  res.json({ status: "ok", ...(await sendActivationToAllPending({ admin: req.user, req })) });
});

router.post(
  "/users/:id/send-activation",
  ...protect("account:provision"),
  validate(idParamSchema, "params"),
  async (req, res) => {
    await sendActivationByAdmin({ admin: req.user, userId: req.valid.params.id, req });
    res.json({ status: "ok" });
  }
);

router.get("/audit-logs", ...protect("audit:read"), validate(auditQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await listAuditLogs(req.valid.query)) });
});

export default router;