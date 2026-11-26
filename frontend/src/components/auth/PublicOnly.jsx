// =====================================================
// frontend/src/components/auth/PublicOnly.jsx
// Guard for the login-type pages: someone already logged in
// is sent to his own interface instead.
// =====================================================

import { Navigate, Outlet, useLocation } from "react-router-dom";
import { FullPageSpinner } from "../ui/Spinner.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { resolvePostLoginPath } from "../../utils/routing.js";

export default function PublicOnly() {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner />;

  if (status === "authenticated") {
    return <Navigate to={resolvePostLoginPath(user, location.state?.from?.pathname)} replace />;
  }

  return <Outlet />;
}