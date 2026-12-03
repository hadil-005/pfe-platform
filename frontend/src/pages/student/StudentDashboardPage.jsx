// =====================================================
// frontend/src/pages/student/StudentDashboardPage.jsx
// The student's home page: project, applications, process.
// =====================================================

import { Link } from "react-router-dom";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import ProcessSteps from "../../components/ui/ProcessSteps.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { getMyAssignment, listMyApplications } from "../../api/applications.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { STUDENT_PAGES } from "../../config/applications.js";
import { STUDENT_ROUTES } from "../../config/catalogue.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { useAuth } from "../../hooks/useAuth.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function StudentDashboardPage() {
  usePageTitle("Tableau de bord");
  const { user } = useAuth();
  const applications = useApiQuery(listMyApplications);
  const project = useApiQuery(getMyAssignment);

  const failed = applications.error ?? project.error;
  const ready = applications.data && project.data;
  const items = applications.data?.items ?? [];
  const pendingCount = items.filter((item) => item.status === "pending").length;
  const assignment = project.data?.assignment;

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle={`Bonjour ${user.displayName}, voici où vous en êtes.`}
      />

      {failed && <Alert tone="error">{toFrenchMessage(failed)}</Alert>}
      {!ready && !failed && <div className="page-loading"><Spinner /></div>}

      {ready && (
        <div className="grid">
          <Card title="Mon projet">
            {assignment ? (
              <>
                <p><strong>{assignment.subject.title}</strong></p>
                <p className="text-muted">Encadrant : {assignment.supervisor.name}</p>
                <div><Button as={Link} to={STUDENT_PAGES.project}>Voir mon projet</Button></div>
              </>
            ) : (
              <>
                <p className="text-muted">Vous n'avez pas encore de projet affecté.</p>
                <div><Button as={Link} to={STUDENT_ROUTES.catalogue}>Choisir un sujet</Button></div>
              </>
            )}
          </Card>

          <Card title="Mes candidatures">
            <div className="stat">
              <span className="stat__value">{pendingCount}</span>
              <span className="text-muted">candidature{pendingCount > 1 ? "s" : ""} en attente de réponse</span>
            </div>
            <p className="text-muted">
              {applications.data.quota.used} active{applications.data.quota.used > 1 ? "s" : ""} sur {applications.data.quota.max} autorisées.
            </p>
            <div><Button as={Link} to={STUDENT_PAGES.applications} variant="secondary">Voir mes candidatures</Button></div>
          </Card>

          <Card title="Déroulement du processus">
            <ProcessSteps />
          </Card>
        </div>
      )}
    </>
  );
}