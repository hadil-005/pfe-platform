// =====================================================
// backend/src/services/auth.service.js
// Login logic: password check, brute-force lock, audit logging.
// =====================================================

import { AUTH_CONFIG } from "../config/auth.js";
import { USER_STATUS } from "../config/constants.js";
import { User } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { createSession } from "./session.service.js";

// ---------- CONFIGURATION ----------
// The same message for "unknown email" and "wrong password":
// an attacker must not learn which emails exist.
const GENERIC_LOGIN_ERROR = "Invalid email or password.";
// -----------------------------------

// A fake hash, used when the email does not exist, so the response time
// is the same as for a real account (prevents guessing emails by timing).
const DUMMY_HASH = await hashPassword("dummy-password-used-only-for-timing");

async function registerFailedAttempt(user) {
  const lockExpired = user.lockUntil && user.lockUntil <= new Date();
  const attempts = lockExpired ? 1 : (user.failedLoginAttempts || 0) + 1;

  const set = { failedLoginAttempts: attempts };
  const update = { $set: set };

  if (attempts >= AUTH_CONFIG.MAX_FAILED_LOGINS) {
    set.lockUntil = new Date(Date.now() + AUTH_CONFIG.LOCK_MINUTES * 60 * 1000);
  } else if (lockExpired) {
    update.$unset = { lockUntil: 1 };
  }
  await User.updateOne({ _id: user._id }, update);
}

export async function loginUser({ email, password }, req) {
  const user = await User.findOne({ email })
    .select("+passwordHash")
    .populate("student", "firstName lastName studentNumber")
    .populate("teacher", "firstName lastName teacherNumber");

  // 1) Locked account
  if (user?.lockUntil && user.lockUntil > new Date()) {
    await logAudit({
      req, actor: user, action: "auth.login", outcome: "failure",
      details: { reason: "account_locked" },
    });
    throw new AppError("Too many failed attempts. Please try again later.", 429);
  }

  // 2) Password check (always performed, even if the user does not exist)
  const hashToCheck = user?.passwordHash || DUMMY_HASH;
  const passwordIsCorrect = await verifyPassword(hashToCheck, password);

  if (!user || !user.passwordHash || !passwordIsCorrect) {
    if (user) await registerFailedAttempt(user);
    await logAudit({
      req, actor: user || undefined, actorEmail: email, action: "auth.login",
      outcome: "failure", details: { reason: "invalid_credentials" },
    });
    throw new AppError(GENERIC_LOGIN_ERROR, 401);
  }

  // 3) Account status (checked only after the password is proven correct)
  if (user.status === USER_STATUS.PENDING) {
    await logAudit({
      req, actor: user, action: "auth.login", outcome: "failure",
      details: { reason: "account_not_activated" },
    });
    throw new AppError("This account is not activated yet.", 403);
  }
  if (user.status === USER_STATUS.DISABLED) {
    await logAudit({
      req, actor: user, action: "auth.login", outcome: "failure",
      details: { reason: "account_disabled" },
    });
    throw new AppError("This account has been disabled. Contact the administration.", 403);
  }

  // 4) Success: reset the counters and open a session
  await User.updateOne(
    { _id: user._id },
    { $set: { failedLoginAttempts: 0, lastLoginAt: new Date() }, $unset: { lockUntil: 1 } }
  );
  const { token, session } = await createSession(user, req);

  await logAudit({ req, actor: user, action: "auth.login", outcome: "success" });
  return { token, session, user };
}