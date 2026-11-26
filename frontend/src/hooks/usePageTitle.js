// =====================================================
// frontend/src/hooks/usePageTitle.js
// Sets the browser tab title: "Connexion — Gestion des PFE".
// =====================================================

import { useEffect } from "react";
import { APP_CONFIG } from "../config/app.js";

export function usePageTitle(title) {
  useEffect(() => {
    document.title = `${title} — ${APP_CONFIG.APP_NAME}`;
  }, [title]);
}