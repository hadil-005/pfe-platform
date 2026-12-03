// =====================================================
// frontend/src/components/layout/AppLayout.jsx
// The application shell shared by the three interfaces:
// header + sidebar + page content (<Outlet/>) + footer.
// =====================================================

import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header.jsx";
import Sidebar from "./Sidebar.jsx";
import Footer from "./Footer.jsx";

export default function AppLayout({ user, navItems, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  // Close the mobile menu when the user navigates to another page
  useEffect(() => {
    // Close the mobile menu after navigation.
    // This state update is intentional.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSidebarOpen(false);
  }, [location.pathname]);
  // Close the mobile menu with the Escape key
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") setSidebarOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">Aller au contenu principal</a>
      <Header
        user={user}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        onLogout={onLogout}
      />
      <div className="app-body">
        <Sidebar
          items={navItems}
          role={user.role}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <main id="main-content" className="app-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  );
}