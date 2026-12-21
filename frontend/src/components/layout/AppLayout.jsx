// =====================================================
// frontend/src/components/layout/AppLayout.jsx
// The application shell shared by the three interfaces:
// header + sidebar + page content (<Outlet/>) + footer.
// Accessibility (Day 28):
//  - on a new page, the focus moves to the content and the view scrolls to
//    the top (a single-page application does not do it by itself, so a
//    screen-reader or keyboard user would not know that the page changed)
//  - the mobile menu takes the focus when it opens, gives it back to the
//    menu button when it closes with Escape, and closes by itself on navigation
// =====================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header.jsx";
import Sidebar from "./Sidebar.jsx";
import Footer from "./Footer.jsx";

export default function AppLayout({ user, navItems, onLogout }) {
  const location = useLocation();
  const mainRef = useRef(null);
  const isFirstPage = useRef(true);
  const menuWasOpen = useRef(false);

  // The menu is "open for ONE page": changing page closes it, with no effect needed
  const [openPath, setOpenPath] = useState(null);
  const sidebarOpen = openPath === location.pathname;
  const closeSidebar = useCallback(() => setOpenPath(null), []);
  const toggleSidebar = () => setOpenPath(sidebarOpen ? null : location.pathname);

  // New page: top of the page, focus on the content (not for the very first page)
  useEffect(() => {
    if (isFirstPage.current) {
      isFirstPage.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  // Escape closes the mobile menu
  useEffect(() => {
    if (!sidebarOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") closeSidebar();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen, closeSidebar]);

  // Focus of the mobile menu: in when it opens, back to its button when it closes
  // (declared AFTER the page effect: after a navigation, the content keeps the focus)
  useEffect(() => {
    if (sidebarOpen) {
      menuWasOpen.current = true;
      document.querySelector("#app-sidebar .nav-link")?.focus();
      return;
    }
    if (!menuWasOpen.current) return;
    menuWasOpen.current = false;
    const active = document.activeElement;
    if (!active || active === document.body || active.closest?.("#app-sidebar")) {
      document.querySelector(".app-header__menu")?.focus();
    }
  }, [sidebarOpen]);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">Aller au contenu principal</a>
      <Header user={user} sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar} onLogout={onLogout} />
      <div className="app-body">
        <Sidebar items={navItems} role={user.role} open={sidebarOpen} onClose={closeSidebar} />
        <main id="main-content" ref={mainRef} className="app-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  );
}