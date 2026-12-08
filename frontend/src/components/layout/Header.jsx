// =====================================================
// frontend/src/components/layout/Header.jsx
// Top bar: menu button (mobile), brand, user, logout.
// =====================================================

import { Link } from "react-router-dom";
import { Menu, X, LogOut } from "lucide-react";
import Button from "../ui/Button.jsx";
import Logo from "./Logo.jsx";
import { APP_CONFIG, ROLE_LABELS } from "../../config/app.js";
import NotificationBell from "../notifications/dossiers/NotificationBell.jsx";

// "Karim Benali" -> "KB"
function getInitials(name = "") {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
}

export default function Header({ user, sidebarOpen, onToggleSidebar, onLogout }) {
  const MenuIcon = sidebarOpen ? X : Menu;

  return (
    <header className="app-header">
      <button
        type="button"
        className="icon-button app-header__menu"
        onClick={onToggleSidebar}
        aria-label={sidebarOpen ? "Fermer le menu" : "Ouvrir le menu"}
        aria-expanded={sidebarOpen}
        aria-controls="app-sidebar"
      >
        <MenuIcon size={22} aria-hidden="true" />
      </button>

      <Link to="/" className="brand">
        <Logo />
        <span className="brand__text">
          <strong>{APP_CONFIG.APP_NAME}</strong>
          <small>{APP_CONFIG.INSTITUTION_NAME}</small>
        </span>
      </Link>

      <div className="app-header__spacer" />
      <NotificationBell role={user.role} />
      <div className="user-chip">
        <span className="avatar" aria-hidden="true">{getInitials(user.displayName)}</span>
        <span className="user-chip__text">
          <strong>{user.displayName}</strong>
          <small>{ROLE_LABELS[user.role]}</small>
        </span>
      </div>

      <Button
        variant="secondary"
        size="sm"
        icon={LogOut}
        onClick={onLogout}
        disabled={!onLogout}
        title={onLogout ? undefined : "La connexion sera activée au jour 7"}
      >
        Se déconnecter
      </Button>
    </header>
  );
}