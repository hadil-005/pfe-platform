// =====================================================
// frontend/src/config/dashboard.js
// Texts of the dashboard: what each pending action says and where it leads.
// =====================================================

const plural = (count, one, many) => (count > 1 ? many : one);

// key = the code sent by the server (backend/src/services/dashboard.service.js)
export const PENDING_ACTIONS = Object.freeze({
  subjects_to_review: {
    label: (n) => `${n} ${plural(n, "sujet attend", "sujets attendent")} votre vérification`,
    cta: "Examiner",
    to: "/admin/sujets",
  },
  dossiers_ready: {
    label: (n) => `${n} ${plural(n, "dossier complet est prêt", "dossiers complets sont prêts")} à être programmé${plural(n, "", "s")}`,
    cta: "Programmer",
    to: "/admin/soutenances/nouvelle",
  },
  defenses_due: {
    label: (n) => `${n} ${plural(n, "soutenance dont la date est arrivée est", "soutenances dont la date est arrivée sont")} à marquer comme réalisée${plural(n, "", "s")}`,
    cta: "Voir",
    to: "/admin/soutenances?status=scheduled",
  },
  reports_missing: {
    label: (n) => `${n} ${plural(n, "rapport de soutenance est", "rapports de soutenance sont")} à déposer`,
    cta: "Voir",
    to: "/admin/soutenances?status=completed",
  },
  dossiers_to_archive: {
    label: (n) => `${n} ${plural(n, "dossier est", "dossiers sont")} à archiver`,
    cta: "Archiver",
    to: "/admin/soutenances?status=report_deposited",
  },
  accounts_pending: {
    label: (n) => `${n} ${plural(n, "compte attend", "comptes attendent")} son activation`,
    cta: "Voir",
    to: "/admin/comptes?status=pending",
  },
});