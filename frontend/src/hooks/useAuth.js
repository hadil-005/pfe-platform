// =====================================================
// frontend/src/hooks/useAuth.js
// In any component:  const { user, login, logout } = useAuth();
// =====================================================

import { useContext } from "react";
import { AuthContext } from "../context/auth-context.js";

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>.");
  return context;
}