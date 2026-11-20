// =====================================================
// backend/src/routes/auth.routes.js
// POST /api/auth/login                open a session
// POST /api/auth/logout               close the session
// GET  /api/auth/me                   who am I (+ CSRF token)
// POST /api/auth/request-activation   email me an activation link
// POST /api/auth/activate             choose my password (link token)
// POST /api/auth/forgot-password      email me a reset link
// POST /api/auth/reset-password       choose a new password (link token)
// =====================================================

import { Router } from "express";
import { authLimiter, sensitiveLimiter } from "../middleware/security.js";
import { validate } from "../middleware/validate.js";
import { requireAuth, authenticated } from "../middleware/auth.js";
import {
  loginSchema, emailOnlySchema, tokenAndPasswordSchema,
} from "../validators/auth.validators.js";
import { loginUser } from "../services/auth.service.js";
import {
  requestActivation, activateAccount, requestPasswordReset, resetPassword,
} from "../services/credentials.service.js";
import {
  setSessionCookie, clearSessionCookie, destroySession,
} from "../services/session.service.js";
import { toPublicUser } from "../utils/userPayload.js";
import { logAudit } from "../utils/audit.js";

// ---------- CONFIGURATION ----------
// The same sentence whether the email exists or not (no account enumeration)
const ACTIVATION_SENT = "If this email belongs to an account waiting for activation, a link has been sent.";
const RESET_SENT = "If this email belongs to an active account, a reset link has been sent.";
// -----------------------------------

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

router.post("/request-activation", sensitiveLimiter, validate(emailOnlySchema), async (req, res) => {
  await requestActivation(req.valid.body.email, req);
  res.json({ status: "ok", message: ACTIVATION_SENT });
});

router.post("/activate", authLimiter, validate(tokenAndPasswordSchema), async (req, res) => {
  await activateAccount(req.valid.body, req);
  res.json({ status: "ok", message: "Your account is now active. You can log in." });
});

router.post("/forgot-password", sensitiveLimiter, validate(emailOnlySchema), async (req, res) => {
  await requestPasswordReset(req.valid.body.email, req);
  res.json({ status: "ok", message: RESET_SENT });
});

router.post("/reset-password", authLimiter, validate(tokenAndPasswordSchema), async (req, res) => {
  await resetPassword(req.valid.body, req);
  res.json({ status: "ok", message: "Your password has been changed. You can log in." });
});

export default router;