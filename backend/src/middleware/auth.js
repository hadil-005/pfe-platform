// =====================================================
// backend/src/middleware/auth.js
// requireAuth     : the request must carry a valid session
// csrfProtection  : requests that change data must carry the CSRF token
// authenticated   : both, in the right order (use this on protected routes)
// =====================================================

import crypto from "crypto";
import { env } from "../config/env.js";
import { AUTH_CONFIG } from "../config/auth.js";
import { USER_STATUS } from "../config/constants.js";
import { Session, User } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import {
  hashToken, clearSessionCookie, destroySession,
} from "../services/session.service.js";

const NOT_AUTHENTICATED = "Authentication required.";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]); // they do not change data

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_CONFIG.COOKIE_NAME];
  if (typeof token !== "string" || token.length === 0 || token.length > 200) {
    return next(new AppError(NOT_AUTHENTICATED, 401));
  }

  const session = await Session.findOne({ tokenHash: hashToken(token) });
  if (!session) {
    clearSessionCookie(res);
    return next(new AppError(NOT_AUTHENTICATED, 401));
  }

  // Session lifetime checks (done here, not only by the automatic cleanup)
  const now = Date.now();
  const idleLimitMs = AUTH_CONFIG.SESSION_IDLE_MINUTES * 60 * 1000;
  const expired =
    session.expiresAt.getTime() <= now ||
    now - session.lastActivityAt.getTime() > idleLimitMs;
  if (expired) {
    await destroySession(session._id);
    clearSessionCookie(res);
    return next(new AppError("Session expired. Please log in again.", 401));
  }

  // The account is checked on EVERY request: a disabled user is cut off immediately
  const user = await User.findById(session.user)
    .populate("student", "firstName lastName studentNumber")
    .populate("teacher", "firstName lastName teacherNumber");
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    await destroySession(session._id);
    clearSessionCookie(res);
    return next(new AppError(NOT_AUTHENTICATED, 401));
  }

  // Refresh "last activity" (at most once per interval, to spare the database)
  const touchMs = AUTH_CONFIG.SESSION_TOUCH_INTERVAL_SECONDS * 1000;
  if (now - session.lastActivityAt.getTime() > touchMs) {
    session.lastActivityAt = new Date(now);
    await session.save();
  }

  req.authSession = session;
  req.user = user;
  next();
}

function safeEqual(a, b) {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && crypto.timingSafeEqual(bufferA, bufferB);
}

// Must run AFTER requireAuth (it needs the session)
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  // Browsers always send "Origin" on such requests: it must be one of our websites
  const origin = req.get("origin");
  if (origin && !env.CLIENT_ORIGINS.includes(origin)) {
    return next(new AppError("Request origin not allowed.", 403));
  }

  const sentToken = req.get("x-csrf-token");
  const expectedToken = req.authSession?.csrfToken;
  if (!sentToken || !expectedToken || !safeEqual(sentToken, expectedToken)) {
    return next(new AppError("Invalid CSRF token.", 403));
  }
  next();
}

export const authenticated = [requireAuth, csrfProtection];