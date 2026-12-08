// =====================================================
// frontend/src/hooks/useUnreadCount.js
// The number of unread notifications, for the bell. It refreshes:
//  - at start, every 3 minutes, and when the browser tab becomes visible again
//  - right after the user reads notifications (NOTIFICATIONS_CHANGED event)
// The interval is long on purpose: many students share the university's
// IP address, and the server limits the requests per IP.
// =====================================================


import { useCallback, useEffect, useState } from "react";
import {
  getUnreadCount,
  NOTIFICATIONS_CHANGED,
} from "../api/notifications.js";

export function useUnreadCount() {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async (signal) => {
    try {
      const data = await getUnreadCount(signal);
      setCount(data.unreadCount ?? 0);
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.error("Could not load unread notifications:", error);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    queueMicrotask(() => refresh(controller.signal));

    const handleChange = () => refresh();

    window.addEventListener(NOTIFICATIONS_CHANGED, handleChange);

    return () => {
      controller.abort();
      window.removeEventListener(NOTIFICATIONS_CHANGED, handleChange);
    };
  }, [refresh]);

  return count;
}
