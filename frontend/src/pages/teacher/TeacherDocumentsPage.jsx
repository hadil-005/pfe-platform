// =====================================================
// frontend/src/pages/teacher/TeacherDocumentsPage.jsx
// "Documents": one section per supervised student. The teacher deposits
// the authorization of defense and reads the student's documents.
// =====================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import DocumentCard from "../../components/documents/DocumentCard.jsx";
import DossierProgress from "../../components/documents/DossierProgress.jsx";
import { getTeacherDossiers, uploadAuthorization } from "../../api/documents.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { TEACHER_PAGES } from "../../config/applications.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function TeacherDocumentsPage() {
  usePageTitle("Documents");
  const { data, error, loading, reload } = useApiQuery(getTeacherDossiers);
  const [notice, setNotice] = useState("");

  // Throws when the server refuses: the form shows the French message
  async function handleUpload(item, file) {
    setNotice("");
    await uploadAuthorization(item.assignmentId, file);
    setNotice(`L'autorisation de soutenance de ${item.student.name} a bien été déposée.`);
    reload();
  }

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <PageHeader title="Documents" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Déposez l'autorisation de soutenance de vos étudiants quand leur travail est prêt, et consultez leurs documents."
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}

        {data.items.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Aucun étudiant à encadrer pour le moment"
            text="Les dossiers apparaissent ici dès que vous avez affecté un étudiant à l'un de vos sujets."
            action={<Button as={Link} to={TEACHER_PAGES.applications}>Voir les candidatures</Button>}
          />
        ) : (
          data.items.map((item) => (
            <section key={item.assignmentId} className="card student-dossier">
              <header className="student-dossier__head">
                <h2>{item.student.name}</h2>
                <p className="text-muted">
                  N° {item.student.studentNumber} · {item.student.formation} · {item.student.specialty} ·
                  Groupe {item.student.group}
                </p>
                <p className="text-muted">Sujet : {item.subject?.title}</p>
              </header>

              <DossierProgress dossier={item.dossier} compact />

              {item.dossier.items.map((docItem) => (
                <DocumentCard
                  key={docItem.type}
                  item={docItem}
                  viewer="teacher"
                  studentNumber={item.student.studentNumber}
                  onUpload={(file) => handleUpload(item, file)}
                />
              ))}
            </section>
          ))
        )}
      </div>
    </>
  );
}