// =====================================================
// frontend/src/components/layout/Footer.jsx
// Footer with a live "server connected" indicator.
// =====================================================

import { APP_CONFIG } from "../../config/app.js";
import { useApiHealth } from "../../hooks/useApiHealth.js";

const HEALTH_LABELS = {
  checking: "Vérification du serveur…",
  online: "Serveur connecté",
  offline: "Serveur indisponible",
};

export default function Footer() {
  const health = useApiHealth(APP_CONFIG.HEALTH_CHECK_INTERVAL_MS);

  return (
    <footer className="app-footer">
      <span>
        © {new Date().getFullYear()} {APP_CONFIG.INSTITUTION_NAME} — Année universitaire {APP_CONFIG.ACADEMIC_YEAR}
      </span>
      <span className={`health health--${health}`} role="status">
        <span className="health__dot" aria-hidden="true" />
        {HEALTH_LABELS[health]}
      </span>
    </footer>
  );
}