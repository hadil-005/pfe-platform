// =====================================================
// frontend/src/pages/teacher/TeacherDashboardPage.jsx
// The teacher's home page: subjects, applications to review, students.
// =====================================================

import { Link } from "react-router-dom";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import ProcessSteps from "../../components/ui/ProcessSteps.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import QuotaIndicator from "../../components/subjects/QuotaIndicator.jsx";
import { listSubjects } from "../../api/subjects.js";
import { getApplicationsOverview, listSupervisedStudents } from "../../api/teacherApplications.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { TEACHER_PAGES } from "../../config/applications.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { useAuth } from "../../hooks/useAuth.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function TeacherDashboardPage() {
  usePageTitle("Tableau de bord");
  const { user } = useAuth();
  const subjects = useApiQuery(listSubjects);
  const applications = useApiQuery(getApplicationsOverview);
  const students = useApiQuery(listSupervisedStudents);

  const failed = subjects.error ?? applications.error ?? students.error;
  const ready = subjects.data && applications.data && students.data;

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle={`Bonjour ${user.displayName}, voici l'état de vos sujets et de vos candidatures.`}
      />

      {failed && <Alert tone="error">{toFrenchMessage(failed)}</Alert>}
      {!ready && !failed && <div className="page-loading"><Spinner /></div>}

      {ready && (
        <div className="grid">
          <Card title="Mes sujets">
            <QuotaIndicator quota={subjects.data.quota} />
            <div><Button as={Link} to={TEACHER_PAGES.subjects} variant="secondary">Gérer mes sujets</Button></div>
          </Card>

          <Card title="Candidatures à traiter">
            <div className="stat">
              <span className="stat__value">{applications.data.counts.pending}</span>
              <span className="text-muted">
                candidature{applications.data.counts.pending > 1 ? "s" : ""} en attente de votre réponse
              </span>
            </div>
            <div><Button as={Link} to={TEACHER_PAGES.applications}>Voir les candidatures</Button></div>
          </Card>

          <Card title="Mes étudiants">
            <div className="stat">
              <span className="stat__value">{students.data.items.length}</span>
              <span className="text-muted">
                étudiant{students.data.items.length > 1 ? "s" : ""} affecté{students.data.items.length > 1 ? "s" : ""}
              </span>
            </div>
            <div><Button as={Link} to={TEACHER_PAGES.students} variant="secondary">Voir mes étudiants</Button></div>
          </Card>

          <Card title="Déroulement du processus">
            <ProcessSteps />
          </Card>
        </div>
      )}
    </>
  );
}