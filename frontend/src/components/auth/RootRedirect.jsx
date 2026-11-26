// =====================================================
// frontend/src/components/auth/RootRedirect.jsx
// The address "/" sends you to the right place.
// =====================================================

import { Navigate } from "react-router-dom";
import { FullPageSpinner } from "../ui/Spinner.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { ROLE_HOME } from "../../config/navigation.js";

export default function RootRedirect() {
  const { status, user } = useAuth();

  if (status === "loading") return <FullPageSpinner />;
  if (status === "authenticated") return <Navigate to={ROLE_HOME[user.role]} replace />;
  return <Navigate to="/login" replace />;
}