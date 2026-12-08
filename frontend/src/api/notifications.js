// =====================================================
// frontend/src/api/notifications.js
// Calls to the notification routes.
// =====================================================

import { api } from "./client.js";

// Fired after reading notifications: the bell listens and refreshes its counter
export const NOTIFICATIONS_CHANGED = "notifications:changed";
export const announceNotificationsChanged = () =>
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));

export function getNotifications({ unreadOnly, page, limit }, signal) {
  const params = new URLSearchParams();
  if (unreadOnly) params.set("unread", "true");
  params.set("page", String(page));
  params.set("limit", String(limit));
  return api.get(`/notifications?${params}`, { signal });
}

export const getUnreadCount = (signal) => api.get("/notifications/unread-count", { signal });

export const markNotificationRead = (id) =>
  api.post(`/notifications/${encodeURIComponent(id)}/read`, {});

export const markAllNotificationsRead = () => api.post("/notifications/read-all", {});