// =====================================================
// frontend/src/App.jsx
// The map of all pages.
//  - public pages : login, first login, forgot password, activation, reset
//  - one protected area per role (RequireRole + RoleShell)
// =====================================================

import { Routes, Route } from "react-router-dom";
import RoleShell from "./components/layout/RoleShell.jsx";
import RequireRole from "./components/auth/RequireRole.jsx";
import PublicOnly from "./components/auth/PublicOnly.jsx";
import RootRedirect from "./components/auth/RootRedirect.jsx";
import LoginPage from "./pages/auth/LoginPage.jsx";
import { RequestActivationPage, ForgotPasswordPage } from "./pages/auth/EmailRequestPages.jsx";
import SetPasswordPage from "./pages/auth/SetPasswordPage.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";
import NotFound from "./pages/NotFound.jsx";
import { NAVIGATION, ROLE_HOME } from "./config/navigation.js";

// Builds the protected routes of one interface from its menu definition
function buildRoleRoutes(role) {
  const home = ROLE_HOME[role];
  const items = NAVIGATION[role];

  return (
    <Route key={role} element={<RequireRole role={role} />}>
      <Route path={home} element={<RoleShell role={role} />}>
        {items.map((item) =>
          item.to === home ? (
            <Route
              key={item.to}
              index
              element={<PlaceholderPage title={item.label} day={item.day} showProcess />}
            />
          ) : (
            <Route
              key={item.to}
              path={item.to.slice(home.length + 1)}
              element={<PlaceholderPage title={item.label} day={item.day} />}
            />
          )
        )}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Route>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      {/* Pages for people who are NOT logged in */}
      <Route element={<PublicOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/request-activation" element={<RequestActivationPage />} />
      </Route>

      {/* Pages opened from the links sent by email (the backend builds these addresses) */}
      <Route path="/activate" element={<SetPasswordPage mode="activate" />} />
      <Route path="/reset-password" element={<SetPasswordPage mode="reset" />} />

      {/* One protected interface per role */}
      {buildRoleRoutes("admin")}
      {buildRoleRoutes("teacher")}
      {buildRoleRoutes("student")}

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}