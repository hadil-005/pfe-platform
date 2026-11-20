// =====================================================
// backend/src/models/AuditLog.js
// Append-only journal of security-relevant events.
// SECURITY: records can be created but NEVER updated or
// deleted through the application. (On Day 29 we also give
// the database account no update/delete right on this collection.)
// NEVER put passwords, tokens or document contents in "details".
// =====================================================

import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const auditLogSchema = new mongoose.Schema({
  actor: { type: ObjectId, ref: "User" },            // empty for anonymous events
  actorEmail: { type: String, trim: true, maxlength: 200 }, // e.g. email typed in a failed login
  actorRole: { type: String, trim: true, maxlength: 20 },
  action: { type: String, required: true, trim: true, maxlength: 80 }, // e.g. "auth.login"
  resourceType: { type: String, trim: true, maxlength: 50 },
  resourceId: { type: String, trim: true, maxlength: 60 },
  outcome: { type: String, enum: ["success", "failure"], required: true },
  ip: { type: String, trim: true, maxlength: 60 },
  userAgent: { type: String, trim: true, maxlength: 300 },
  details: { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1 });

// ---------- Append-only protection ----------
const BLOCKED_MESSAGE = "Audit logs are append-only: update and delete are forbidden.";

function blockOperation() {
  throw new Error(BLOCKED_MESSAGE);
}

auditLogSchema.pre(
  [
    "updateOne", "updateMany", "replaceOne",
    "findOneAndUpdate", "findOneAndReplace", "findOneAndDelete",
    "deleteOne", "deleteMany",
  ],
  blockOperation
);
auditLogSchema.pre("deleteOne", { document: true, query: false }, blockOperation);
auditLogSchema.pre("save", function () {
  if (!this.isNew) blockOperation(); // modifying an existing record
});

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);