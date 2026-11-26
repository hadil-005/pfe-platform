// =====================================================
// frontend/src/components/layout/RoleShell.jsx
// The application shell of one role, connected to the logged-in user.
// =====================================================

import AppLayout from "./AppLayout.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { NAVIGATION } from "../../config/navigation.js";

export default function RoleShell({ role }) {
  const { user, logout } = useAuth();
  return <AppLayout user={user} navItems={NAVIGATION[role]} onLogout={logout} />;
}