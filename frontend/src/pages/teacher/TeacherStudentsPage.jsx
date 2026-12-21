// =====================================================
// frontend/src/pages/teacher/TeacherStudentsPage.jsx
// "Mes étudiants": the students assigned to the teacher's subjects.
// =====================================================

import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { listSupervisedStudents } from "../../api/teacherApplications.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { TEACHER_PAGES } from "../../config/applications.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDate } from "../../utils/format.js";

export default function TeacherStudentsPage() {
  usePageTitle("Mes étudiants");
  const { data, error, loading, reload } = useApiQuery(listSupervisedStudents);

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <PageHeader title="Mes étudiants" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Mes étudiants"
        subtitle="Les étudiants affectés à vos sujets."
      />

      {data.items.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Aucun étudiant affecté pour le moment"
          text="Acceptez une candidature pour affecter un étudiant à l'un de vos sujets."
          action={<Button as={Link} to={TEACHER_PAGES.applications}>Voir les candidatures</Button>}
        />
      ) : (
        <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
          <table className="table">
            <caption className="sr-only">Étudiants encadrés</caption>
            <thead>
              <tr>
                <th scope="col">Étudiant</th>
                <th scope="col">N°</th>
                <th scope="col">Formation</th>
                <th scope="col">Contact</th>
                <th scope="col">Sujet</th>
                <th scope="col">Affecté le</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.student.name}</strong></td>
                  <td>{item.student.studentNumber}</td>
                  <td>{item.student.formation} · {item.student.specialty} · {item.student.group}</td>
                  <td><a href={`mailto:${item.student.email}`}>{item.student.email}</a></td>
                  <td>{item.subject?.title}</td>
                  <td className="text-muted">{formatDate(item.assignedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}




