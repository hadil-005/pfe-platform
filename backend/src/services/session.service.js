// =====================================================
// backend/src/services/session.service.js
// Creating, destroying sessions and handling the cookie.
// =====================================================

import crypto from "crypto";
import { env } from "../config/env.js";
import { AUTH_CONFIG } from "../config/auth.js";
import { Session } from "../models/index.js";

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Cookie options: JavaScript cannot read it (httpOnly), it is not sent
// from other websites on forms (sameSite), and it needs HTTPS in production.
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  path: "/",
};

export async function createSession(user, req) {
  // New random token at EVERY login (prevents "session fixation")
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();

  const session = await Session.create({
    user: user._id,
    tokenHash: hashToken(token),
    csrfToken: crypto.randomBytes(32).toString("base64url"),
    lastActivityAt: new Date(now),
    expiresAt: new Date(now + AUTH_CONFIG.SESSION_ABSOLUTE_HOURS * 3600 * 1000),
    ip: req.ip,
    userAgent: req.get("user-agent")?.slice(0, 300),
  });

  return { token, session };
}

export async function destroySession(sessionId) {
  await Session.deleteOne({ _id: sessionId });
}

// Used later when an account is disabled or a password changes
export async function destroyAllSessionsOfUser(userId) {
  await Session.deleteMany({ user: userId });
}

export function setSessionCookie(res, token, expiresAt) {
  res.cookie(AUTH_CONFIG.COOKIE_NAME, token, { ...COOKIE_OPTIONS, expires: expiresAt });
}

export function clearSessionCookie(res) {
  res.clearCookie(AUTH_CONFIG.COOKIE_NAME, COOKIE_OPTIONS);
}