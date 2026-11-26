// =====================================================
// frontend/src/components/auth/RequireRole.jsx
// Guard: only a logged-in user with the right role gets through.
// REMINDER: this is a convenience for the user. The real protection
// is on the backend (protect("permission")), which refuses the
// request even if someone bypasses this component.
// =====================================================

import { Navigate, Outlet, useLocation } from "react-router-dom";
import { FullPageSpinner } from "../ui/Spinner.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLE_HOME } from "../../config/navigation.js";

export default function RequireRole({ role }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner />;

  // Not logged in: login page (remembering where the user wanted to go)
  if (status !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Logged in but wrong interface: back to his own home
  if (user.role !== role) {
    return <Navigate to={ROLE_HOME[user.role]} replace />;
  }

  return <Outlet />;
}