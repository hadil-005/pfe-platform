// =====================================================
// backend/src/models/Session.js
// A logged-in session. We store only the SHA-256 HASH of the
// cookie token: a leaked database cannot be used to hijack sessions.
// =====================================================

import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const sessionSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    csrfToken: { type: String, required: true },
    lastActivityAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    ip: { type: String, maxlength: 60 },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// MongoDB automatically deletes expired sessions (checked about once a minute)
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model("Session", sessionSchema);