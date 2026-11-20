// =====================================================
// backend/src/utils/audit.js
// The ONE function used everywhere to write audit logs.
// It never throws: a logging problem must not break a request.
// =====================================================

import { AuditLog } from "../models/index.js";

// Any detail whose name contains one of these words is dropped
const SENSITIVE_WORDS = ["password", "hash", "token", "secret", "cookie", "authorization", "csrf"];

// Keeps only simple values (text, numbers, booleans) with safe names
function sanitizeDetails(details) {
  if (!details || typeof details !== "object") return undefined;
  const clean = {};
  for (const [key, value] of Object.entries(details)) {
    const lowerKey = key.toLowerCase();
    if (SENSITIVE_WORDS.some((word) => lowerKey.includes(word))) continue;
    if (["string", "number", "boolean"].includes(typeof value)) {
      clean[key] = typeof value === "string" ? value.slice(0, 200) : value;
    }
  }
  return clean;
}

export async function logAudit({
  req,
  actor,          // the User document (optional)
  actorEmail,     // e.g. the email typed in a failed login
  action,         // e.g. "auth.login"
  outcome,        // "success" or "failure"
  resourceType,
  resourceId,
  details,
}) {
  try {
    await AuditLog.create({
      actor: actor?._id,
      actorEmail: actorEmail ? String(actorEmail).slice(0, 200) : actor?.email,
      actorRole: actor?.role,
      action,
      outcome,
      resourceType,
      resourceId: resourceId ? String(resourceId) : undefined,
      ip: req?.ip,
      userAgent: req?.get?.("user-agent")?.slice(0, 300),
      details: sanitizeDetails(details),
    });
  } catch (error) {
    console.error("[AUDIT] Could not write log:", error.message);
  }
}