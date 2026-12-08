// =====================================================
// frontend/src/components/notifications/NotificationBell.jsx
// The bell of the header: a link to the notifications page of the
// user's interface, with the number of unread notifications.
// =====================================================

import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { ROLE_HOME } from "../../../config/navigation.js";
import { useUnreadCount } from "../../../hooks/useUnreadCount.js";

export default function NotificationBell({ role }) {
  const count = useUnreadCount();
  const label = count > 0
    ? `Notifications (${count} non lue${count > 1 ? "s" : ""})`
    : "Notifications";

  return (
    <Link
      to={`${ROLE_HOME[role]}/notifications`}
      className="icon-button notification-bell"
      aria-label={label}
      title={label}
    >
      <Bell size={20} aria-hidden="true" />
      {count > 0 && (
        <span className="notification-bell__count" aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}