// =====================================================
// frontend/src/hooks/useApiHealth.js
// Tells whether the backend answers: "checking", "online", "offline".
// Used by the footer indicator.
// =====================================================

import { useEffect, useState } from "react";
import { api } from "../api/client.js";

export function useApiHealth(intervalMs) {
  const [state, setState] = useState("checking");

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        await api.get("/health");
        if (!cancelled) setState("online");
      } catch {
        if (!cancelled) setState("offline");
      }
    }

    check();
    const timer = setInterval(check, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [intervalMs]);

  return state;
}