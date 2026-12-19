// =====================================================
// backend/src/services/notification.service.js
// Creating, listing and reading notifications.
// A notification belongs to ONE user: nobody reads or changes another's.
// =====================================================

import { ROLES, USER_STATUS } from "../config/constants.js";
import { Notification, User } from "../models/index.js";
import { AppError } from "../utils/AppError.js";

// What a user receives about a notification (explicit whitelist)
export function toNotificationView(notification) {
  return {
    id: String(notification._id),
    type: notification.type,
    title: notification.title,
    message: notification.message,
    link: notification.link ?? null,
    read: Boolean(notification.readAt),
    createdAt: notification.createdAt,
  };
}

// Creates one notification per user. Throws if the database fails
// (used directly by the reminder, where the administrator must know).
export async function createNotifications(userIds, { type, title, message, link, reference }) {
  const unique = [...new Set(userIds.map(String))];
  if (unique.length === 0) return 0;
  await Notification.insertMany(
    unique.map((user) => ({ user, type, title, message, link, reference })),
    { ordered: false }
  );
  return unique.length;
}

// Runs a notification task WITHOUT ever letting its failure break the action
// that triggered it: a deposit must succeed even if the notification cannot be written.
export async function safely(task) {
  try {
    await task();
  } catch (error) {
    console.error("[NOTIFICATION] Could not notify:", error.message);
  }
}

// ----- Who to notify (ACTIVE accounts only) -----
const ids = (users) => users.map((user) => user._id);

export async function findAdminUserIds() {
  return ids(await User.find({ role: ROLES.ADMIN, status: USER_STATUS.ACTIVE }).select("_id").lean());
}
export async function findTeacherUserIds(teacherId) {
  return ids(await User.find({ teacher: teacherId, status: USER_STATUS.ACTIVE }).select("_id").lean());
}
export async function findStudentUserIds(studentId) {
  return ids(await User.find({ student: studentId, status: USER_STATUS.ACTIVE }).select("_id").lean());
}

// ----- Reading (always restricted to the logged-in user) -----
export const countUnread = (user) => Notification.countDocuments({ user: user._id, readAt: null });

export async function listNotifications(user, { unread, page, limit }) {
  const filter = { user: user._id, ...(unread ? { readAt: null } : {}) };

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    countUnread(user),
  ]);

  return {
    items: items.map(toNotificationView),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    unreadCount,
  };
}

// Somebody else's notification "does not exist" (404)
export async function markRead(user, notificationId) {
  const notification = await Notification.findOne({ _id: notificationId, user: user._id });
  if (!notification) throw new AppError("Resource not found.", 404);

  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }
  return toNotificationView(notification);
}

export async function markAllRead(user) {
  const result = await Notification.updateMany(
    { user: user._id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return result.modifiedCount;
}
