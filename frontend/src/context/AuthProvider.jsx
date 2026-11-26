// =====================================================
// frontend/src/context/AuthProvider.jsx
// Keeps "who is logged in" for the whole application.
//   status: "loading" (checking the session) | "authenticated" | "anonymous"
// The user lives in memory only. At every page load we ask the
// server (GET /auth/me): the cookie decides, not the browser storage.
// =====================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, setCsrfToken, setUnauthorizedHandler } from "../api/client.js";
import { AuthContext } from "./auth-context.js";

// Makes sure the header always has a name to display
function normalizeUser(user) {
  return { ...user, displayName: user.displayName || user.email };
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearSession = useCallback(() => {
    setCsrfToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  // The server said 401 on a normal request: the session ended
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      setSessionExpired(true);
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // At startup: is there a valid session cookie?
  useEffect(() => {
    let cancelled = false;
    api
      .get("/auth/me", { silent401: true })
      .then((data) => {
        if (cancelled) return;
        setCsrfToken(data.csrfToken);
        setUser(normalizeUser(data.user));
        setStatus("authenticated");
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const data = await api.post("/auth/login", { email, password }, { silent401: true });
    setCsrfToken(data.csrfToken);
    const loggedUser = normalizeUser(data.user);
    setUser(loggedUser);
    setSessionExpired(false);
    setStatus("authenticated");
    return loggedUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Even if the server cannot be reached, we forget the session locally
    } finally {
      setSessionExpired(false);
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, status, sessionExpired, login, logout }),
    [user, status, sessionExpired, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}