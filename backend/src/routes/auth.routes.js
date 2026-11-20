// =====================================================
// backend/src/routes/auth.routes.js
// POST /api/auth/login   : open a session
// POST /api/auth/logout  : close the session
// GET  /api/auth/me      : who am I (also returns the CSRF token)
// =====================================================

import { Router } from "express";
import { authLimiter } from "../middleware/security.js";
import { validate } from "../middleware/validate.js";
import { requireAuth, authenticated } from "../middleware/auth.js";
import { loginSchema } from "../validators/auth.validators.js";
import { loginUser } from "../services/auth.service.js";
import {
  setSessionCookie, clearSessionCookie, destroySession,
} from "../services/session.service.js";
import { toPublicUser } from "../utils/userPayload.js";
import { logAudit } from "../utils/audit.js";

const router = Router();

router.post("/login", authLimiter, validate(loginSchema), async (req, res) => {
  const { token, session, user } = await loginUser(req.valid.body, req);
  setSessionCookie(res, token, session.expiresAt);
  res.json({
    status: "ok",
    user: toPublicUser(user),
    csrfToken: session.csrfToken, // the frontend keeps it in memory and sends it back
  });
});

router.post("/logout", ...authenticated, async (req, res) => {
  await destroySession(req.authSession._id);
  clearSessionCookie(res);
  await logAudit({ req, actor: req.user, action: "auth.logout", outcome: "success" });
  res.json({ status: "ok" });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({
    status: "ok",
    user: toPublicUser(req.user),
    csrfToken: req.authSession.csrfToken,
  });
});

export default router;