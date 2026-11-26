// =====================================================
// frontend/src/components/layout/Sidebar.jsx
// Side navigation. On small screens it slides in over the page.
// =====================================================

import { NavLink } from "react-router-dom";
import { ROLE_LABELS } from "../../config/app.js";

export default function Sidebar({ items, role, open, onClose }) {
  return (
    <>
      <aside id="app-sidebar" className={`app-sidebar${open ? " is-open" : ""}`}>
        <p className="sidebar-role">{ROLE_LABELS[role]}</p>
        <nav aria-label="Navigation principale">
          <ul className="nav-list">
            {items.map(({ label, to, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      {open && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
    </>
  );
}