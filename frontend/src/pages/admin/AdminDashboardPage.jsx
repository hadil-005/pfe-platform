// =====================================================
// frontend/src/pages/admin/AdminDashboardPage.jsx
// The administrator's home page: every indicator of the specification,
// each linking to its detailed page, and the pending actions.
// =====================================================

import { RefreshCw } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import BreakdownBar from "../../components/dashboard/BreakdownBar.jsx";
import PendingActions from "../../components/dashboard/PendingActions.jsx";
import StatCard from "../../components/dashboard/StatCard.jsx";
import { getAdminDashboard } from "../../api/dashboard.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDateTime } from "../../utils/format.js";

function MiniStats({ items }) {
  return (
    <div className="mini-stats">
      {items.map(({ label, value }) => (
        <div key={label} className="mini-stat">
          <span className="mini-stat__value">{value}</span>
          <span className="mini-stat__label">{label}</span>
        </div>
      ))}
    </div>
  );
}

export default function AdminDashboardPage() {
  usePageTitle("Tableau de bord");
  const { data, error, loading, reload } = useApiQuery(getAdminDashboard, { keepPrevious: true });

  if (!data && !error) return <div className="page-loading"><Spinner /></div>;
  if (error && !data) {
    return (
      <>
        <PageHeader title="Tableau de bord" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  const { students, teachers, subjects, applications, projects, dossiers, defenses, reports } = data;

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle={`Année universitaire ${data.academicYear} — situation au ${formatDateTime(data.generatedAt)}`}
        actions={
          <Button variant="secondary" icon={RefreshCw} onClick={reload} disabled={loading}>
            {loading ? "Actualisation…" : "Actualiser"}
          </Button>
        }
      />

      <div className="stack">
        {error && <Alert tone="error">{toFrenchMessage(error)}</Alert>}

        <PendingActions actions={data.pendingActions} />

        <div className="grid">
          <StatCard
            title="Étudiants"
            value={students.total}
            caption="étudiants concernés par les PFE"
            link={{ to: "/admin/affectations", label: "Voir les affectations" }}
          >
            <BreakdownBar
              label="Situation des étudiants"
              segments={[
                { label: "affectés", value: students.assigned, tone: "success" },
                { label: "en attente", value: students.pending, tone: "warning" },
                { label: "non affectés", value: students.unassigned, tone: "danger" },
              ]}
            />
          </StatCard>

          <StatCard
            title="Enseignants"
            value={teachers.total}
            caption="enseignants inscrits"
            link={{ to: "/admin/ressources?view=jury", label: "Voir les jurys" }}
          />

          <StatCard title="Sujets" link={{ to: "/admin/sujets", label: "Voir les sujets" }}>
            <MiniStats
              items={[
                { label: "proposés", value: subjects.proposed },
                { label: "validés", value: subjects.validated },
                { label: "refusés", value: subjects.refused },
                { label: "publiés", value: subjects.published },
              ]}
            />
            <p className="text-muted">
              {subjects.awaitingReview} sujet{subjects.awaitingReview > 1 ? "s" : ""} en attente de vérification.
            </p>
          </StatCard>

          <StatCard title="Candidatures" value={applications.total} caption="candidatures enregistrées">
            <BreakdownBar
              label="Candidatures par état"
              segments={[
                { label: "en attente", value: applications.pending, tone: "warning" },
                { label: "acceptées", value: applications.accepted, tone: "success" },
                { label: "refusées", value: applications.refused, tone: "danger" },
                { label: "retirées", value: applications.withdrawn, tone: "neutral" },
              ]}
            />
          </StatCard>

          <StatCard
            title="Projets en cours"
            value={projects.inProgress}
            caption={`${projects.finished} projet${projects.finished > 1 ? "s" : ""} terminé${projects.finished > 1 ? "s" : ""} (rapport déposé)`}
          />

          <StatCard
            title="Dossiers"
            value={dossiers.total}
            caption="dossiers de projets affectés"
            link={{ to: "/admin/dossiers", label: "Suivre les dossiers" }}
          >
            <BreakdownBar
              label="État des dossiers"
              segments={[
                { label: "complets", value: dossiers.complete, tone: "success" },
                { label: "incomplets", value: dossiers.incomplete, tone: "warning" },
              ]}
            />
          </StatCard>

          <StatCard title="Soutenances" link={{ to: "/admin/soutenances", label: "Voir le planning" }}>
            <MiniStats
              items={[
                { label: "programmées", value: defenses.scheduled },
                { label: "réalisées", value: defenses.realised },
                { label: "annulées", value: defenses.cancelled },
              ]}
            />
          </StatCard>

          <StatCard
            title="Rapports de soutenance"
            value={reports.deposited}
            caption="rapports déposés"
            link={{ to: "/admin/archives", label: "Voir les archives" }}
          >
            <p className="text-muted">
              {defenses.archived} dossier{defenses.archived > 1 ? "s" : ""} archivé{defenses.archived > 1 ? "s" : ""}.
            </p>
          </StatCard>
        </div>
      </div>
    </>
  );
}