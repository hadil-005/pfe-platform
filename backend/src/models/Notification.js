// =====================================================
// backend/src/models/Notification.js
// In-app notification for a user.
// =====================================================

import mongoose from "mongoose";

// ---------- CONFIGURATION ----------
const RETENTION_DAYS = 180; // old notifications are deleted automatically
// -----------------------------------

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, required: true, trim: true, maxlength: 50 },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    link: { type: String, trim: true, maxlength: 300 },
    reference: { type: String, trim: true, maxlength: 100 },
    readAt: { type: Date },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
// Used by the reminder cooldown ("already reminded in the last 24 h?")
notificationSchema.index({ user: 1, type: 1, reference: 1, createdAt: -1 });
// MongoDB deletes a notification automatically after RETENTION_DAYS
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 3600 });

export const Notification = mongoose.model("Notification", notificationSchema);