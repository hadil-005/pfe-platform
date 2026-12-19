// =====================================================
// backend/src/services/credentials.service.js
// Account activation and password reset.
// Tokens: random, single-use, short-lived, stored only as a HASH.
// The routes always answer the same message whether the email
// exists or not (no account enumeration).
// =====================================================

import crypto from "crypto";
import { AUTH_CONFIG } from "../config/auth.js";
import { env } from "../config/env.js";
import { USER_STATUS } from "../config/constants.js";
import { User } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { sendMail } from "../utils/mailer.js";
import { hashPassword } from "../utils/password.js";
import { hashToken, destroyAllSessionsOfUser } from "./session.service.js";

// ---------- CONFIGURATION ----------
const INVALID_LINK_MESSAGE = "This link is invalid or has expired.";
const APP_URL = env.CLIENT_ORIGINS[0]; // the frontend address used inside emails
const HOUR_MS = 3600 * 1000;
const MINUTE_MS = 60 * 1000;
// -----------------------------------

function generateToken() {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

// A link was issued less than COOLDOWN ago? Then we do not send another one.
function isCooldownActive(expiresAt, lifetimeMs) {
  if (!expiresAt) return false;
  const issuedAt = expiresAt.getTime() - lifetimeMs;
  return Date.now() - issuedAt < AUTH_CONFIG.TOKEN_RESEND_COOLDOWN_MINUTES * MINUTE_MS;
}

// The password must not simply contain the first part of the email
function assertPasswordAcceptable(password, email) {
  const localPart = email.split("@")[0].toLowerCase();
  if (localPart.length >= 4 && password.toLowerCase().includes(localPart)) {
    throw new AppError("The password must not contain your email name.", 400);
  }
}

// We do not wait for the email to be sent (same response time for every email)
function sendInBackground(message) {
  sendMail(message).catch((error) => console.error("[MAIL] Could not send:", error.message));
}

// ---------- ACTIVATION ----------
export async function requestActivation(email, req) {
  const user = await User.findOne({ email });
  if (!user || user.status !== USER_STATUS.PENDING) return; // silent on purpose

  const lifetimeMs = AUTH_CONFIG.ACTIVATION_TOKEN_HOURS * HOUR_MS;
  if (isCooldownActive(user.activationExpiresAt, lifetimeMs)) return;

  const { token, tokenHash } = generateToken();
  await User.updateOne(
    { _id: user._id },
    { $set: { activationTokenHash: tokenHash, activationExpiresAt: new Date(Date.now() + lifetimeMs) } }
  );

  sendInBackground({
    to: user.email,
    subject: "Activate your PFE platform account",
    text: `Open this link to choose your password (valid ${AUTH_CONFIG.ACTIVATION_TOKEN_HOURS} hours):\n${APP_URL}/activate?token=${token}`,
  });
  await logAudit({ req, actor: user, action: "auth.activation_requested", outcome: "success" });
}

export async function activateAccount({ token, password }, req) {
  const tokenHash = hashToken(token);
  const user = await User.findOne({ activationTokenHash: tokenHash });

  const isValid =
    user &&
    user.status === USER_STATUS.PENDING &&
    user.activationExpiresAt &&
    user.activationExpiresAt > new Date();
  if (!isValid) {
    await logAudit({ req, action: "auth.activate", outcome: "failure", details: { reason: "invalid_token" } });
    throw new AppError(INVALID_LINK_MESSAGE, 400);
  }

  assertPasswordAcceptable(password, user.email);
  const passwordHash = await hashPassword(password);

  // The token hash is part of the filter: if two requests use the same
  // link at the same time, only ONE of them can succeed (single use).
  const result = await User.updateOne(
    { _id: user._id, activationTokenHash: tokenHash },
    {
      $set: { passwordHash, status: USER_STATUS.ACTIVE, passwordChangedAt: new Date(), failedLoginAttempts: 0 },
      $unset: { activationTokenHash: 1, activationExpiresAt: 1, lockUntil: 1 },
    }
  );
  if (result.modifiedCount !== 1) throw new AppError(INVALID_LINK_MESSAGE, 400);

  await logAudit({ req, actor: user, action: "auth.activate", outcome: "success" });
}

// ---------- PASSWORD RESET ----------
export async function requestPasswordReset(email, req) {
  const user = await User.findOne({ email });
  if (!user || user.status !== USER_STATUS.ACTIVE) return; // disabled / pending: silent

  const lifetimeMs = AUTH_CONFIG.RESET_TOKEN_MINUTES * MINUTE_MS;
  if (isCooldownActive(user.passwordResetExpiresAt, lifetimeMs)) return;

  const { token, tokenHash } = generateToken();
  await User.updateOne(
    { _id: user._id },
    { $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: new Date(Date.now() + lifetimeMs) } }
  );

  sendInBackground({
    to: user.email,
    subject: "Reset your PFE platform password",
    text: `Open this link to choose a new password (valid ${AUTH_CONFIG.RESET_TOKEN_MINUTES} minutes):\n${APP_URL}/reset-password?token=${token}\nIf you did not ask for this, ignore this email.`,
  });
  await logAudit({ req, actor: user, action: "auth.reset_requested", outcome: "success" });
}

export async function resetPassword({ token, password }, req) {
  const tokenHash = hashToken(token);
  const user = await User.findOne({ passwordResetTokenHash: tokenHash });

  const isValid =
    user &&
    user.status === USER_STATUS.ACTIVE &&
    user.passwordResetExpiresAt &&
    user.passwordResetExpiresAt > new Date();
  if (!isValid) {
    await logAudit({ req, action: "auth.reset_password", outcome: "failure", details: { reason: "invalid_token" } });
    throw new AppError(INVALID_LINK_MESSAGE, 400);
  }

  assertPasswordAcceptable(password, user.email);
  const passwordHash = await hashPassword(password);

  const result = await User.updateOne(
    { _id: user._id, passwordResetTokenHash: tokenHash },
    {
      $set: { passwordHash, passwordChangedAt: new Date(), failedLoginAttempts: 0 },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1, lockUntil: 1 },
    }
  );
  if (result.modifiedCount !== 1) throw new AppError(INVALID_LINK_MESSAGE, 400);

  // Whoever had a session (maybe an attacker) is logged out everywhere
  await destroyAllSessionsOfUser(user._id);
  await logAudit({ req, actor: user, action: "auth.reset_password", outcome: "success" });
}
// ---------- ACTIVATION SENT BY AN ADMINISTRATOR ----------
const MAX_BULK_ACTIVATIONS = 500; // one call never sends more than this

// Creates a new single-use link and emails it. Returns "sent" or "cooldown"
// (a link was already issued less than TOKEN_RESEND_COOLDOWN_MINUTES ago).
async function issueActivationLink(user) {
  const lifetimeMs = AUTH_CONFIG.ACTIVATION_TOKEN_HOURS * HOUR_MS;
  if (isCooldownActive(user.activationExpiresAt, lifetimeMs)) return "cooldown";

  const { token, tokenHash } = generateToken();
  await User.updateOne(
    { _id: user._id },
    { $set: { activationTokenHash: tokenHash, activationExpiresAt: new Date(Date.now() + lifetimeMs) } }
  );
  sendInBackground({
    to: user.email,
    subject: "Activate your PFE platform account",
    text: `Open this link to choose your password (valid ${AUTH_CONFIG.ACTIVATION_TOKEN_HOURS} hours):\n${APP_URL}/activate?token=${token}`,
  });
  return "sent";
}

// One pending account
export async function sendActivationByAdmin({ admin, userId, req }) {
  const user = await User.findById(userId);
  if (!user) throw new AppError("Resource not found.", 404);
  if (user.status !== USER_STATUS.PENDING) {
    throw new AppError("Only a pending account can receive an activation link.", 409);
  }
  if ((await issueActivationLink(user)) === "cooldown") {
    throw new AppError("An activation link was sent recently. Wait a few minutes.", 409);
  }
  await logAudit({
    req, actor: admin, action: "account.activation_sent", outcome: "success",
    resourceType: "user", resourceId: user._id,
  });
}

// Every pending account (the ones that received a link a moment ago are skipped)
export async function sendActivationToAllPending({ admin, req }) {
  const users = await User.find({ status: USER_STATUS.PENDING }).limit(MAX_BULK_ACTIVATIONS);
  let sent = 0;
  let skipped = 0;
  for (const user of users) {
    if ((await issueActivationLink(user)) === "sent") sent += 1;
    else skipped += 1;
  }
  await logAudit({
    req, actor: admin, action: "account.activation_bulk", outcome: "success",
    details: { sent, skipped },
  });
  return { sent, skipped };
}