// =====================================================
// frontend/src/pages/student/MyProjectPage.jsx
// "Mon projet": the assigned subject and the supervisor.
// =====================================================

import { Link } from "react-router-dom";
import { Lightbulb } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import SubjectSheet from "../../components/subjects/SubjectSheet.jsx";
import { getMyAssignment } from "../../api/applications.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { STUDENT_PAGES } from "../../config/applications.js";
import { STUDENT_ROUTES } from "../../config/catalogue.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDate } from "../../utils/format.js";

export default function MyProjectPage() {
  usePageTitle("Mon projet");
  const { data, error, loading, reload } = useApiQuery(getMyAssignment);

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <PageHeader title="Mon projet" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  const { assignment } = data;

  if (!assignment) {
    return (
      <>
        <PageHeader title="Mon projet" />
        <EmptyState
          icon={Lightbulb}
          title="Vous n'avez pas encore de projet"
          text="Votre projet apparaîtra ici dès qu'un enseignant aura accepté votre candidature."
          action={
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
              <Button as={Link} to={STUDENT_ROUTES.catalogue}>Voir le catalogue</Button>
              <Button as={Link} to={STUDENT_PAGES.applications} variant="secondary">Mes candidatures</Button>
            </div>
          }
        />
      </>
    );
  }

  const { subject, supervisor } = assignment;

  return (
    <>
      <PageHeader
        title={subject.title}
        subtitle={`Affecté le ${formatDate(assignment.assignedAt)}`}
      />

      <div className="detail-layout">
        <SubjectSheet subject={subject} />

        <div className="stack">
          <Card title="Mon encadrant">
            <p><strong>{supervisor.name}</strong></p>
            {supervisor.department && <p className="text-muted">{supervisor.department}</p>}
            <p><a href={`mailto:${supervisor.email}`}>{supervisor.email}</a></p>
          </Card>

          <Card title="Prochaines étapes">
            <ol className="rules" style={{ paddingLeft: "1.2rem", listStyle: "decimal" }}>
              <li>Vous réalisez votre projet avec votre encadrant.</li>
              <li>Votre encadrant dépose l'autorisation de soutenance.</li>
              <li>Vous déposez la version finale de votre mémoire et le rapport de plagiat.</li>
              <li>L'administration programme votre soutenance et vous en informe.</li>
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}