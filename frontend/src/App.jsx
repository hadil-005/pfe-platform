// =====================================================
// frontend/src/App.jsx
// The map of all pages.
// TEMPORARY (Day 6): each interface uses a fake user so you can
// preview the layouts. On Day 7 the real login and the route
// guards replace PREVIEW_USERS.
// =====================================================

import { Routes, Route } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout.jsx";
import HomePreview from "./pages/HomePreview.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";
import NotFound from "./pages/NotFound.jsx";
import { NAVIGATION, ROLE_HOME } from "./config/navigation.js";

// ---------- CONFIGURATION (temporary) ----------
const PREVIEW_USERS = {
  admin: { displayName: "Administration PFE", role: "admin" },
  teacher: { displayName: "Karim Benali", role: "teacher" },
  student: { displayName: "Amine Cherif", role: "student" },
};
// -----------------------------------------------

// Builds the routes of one interface from its menu definition
function buildRoleRoutes(role) {
  const home = ROLE_HOME[role];
  const items = NAVIGATION[role];

  return (
    <Route
      key={role}
      path={home}
      element={<AppLayout user={PREVIEW_USERS[role]} navItems={items} />}
    >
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
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePreview />} />
      {buildRoleRoutes("admin")}
      {buildRoleRoutes("teacher")}
      {buildRoleRoutes("student")}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}