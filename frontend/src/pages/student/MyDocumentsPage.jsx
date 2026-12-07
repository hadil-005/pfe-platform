// =====================================================
// frontend/src/pages/student/MyDocumentsPage.jsx
// "Mes documents": the three mandatory documents of the student's dossier.
// =====================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import DocumentCard from "../../components/documents/DocumentCard.jsx";
import DossierProgress from "../../components/documents/DossierProgress.jsx";
import { getMyDossier, uploadStudentDocument } from "../../api/documents.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { STUDENT_PAGES } from "../../config/applications.js";
import { STUDENT_ROUTES } from "../../config/catalogue.js";
import { DOCUMENT_TYPES } from "../../config/documents.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function MyDocumentsPage() {
  usePageTitle("Mes documents");
  const { data, error, loading, reload } = useApiQuery(getMyDossier);
  const [notice, setNotice] = useState("");

  // Throws when the server refuses: the form shows the French message
  async function handleUpload(type, file) {
    setNotice("");
    await uploadStudentDocument(type, file);
    setNotice(`Le document « ${DOCUMENT_TYPES[type].label} » a bien été déposé.`);
    reload();
  }

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <PageHeader title="Mes documents" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  // No project yet: no dossier
  if (!data.assignment) {
    return (
      <>
        <PageHeader title="Mes documents" />
        <EmptyState
          icon={FileText}
          title="Votre dossier sera disponible après votre affectation"
          text="Dès qu'un enseignant aura accepté votre candidature, vous pourrez suivre et déposer vos documents ici."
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

  const { assignment, dossier } = data;

  return (
    <>
      <PageHeader
        title="Mes documents"
        subtitle={`Projet : ${assignment.subjectTitle} — encadrant : ${assignment.supervisorName}`}
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}

        <Card title="Avancement de mon dossier">
          <DossierProgress dossier={dossier} />
        </Card>

        {dossier.items.map((item) => (
          <DocumentCard
            key={item.type}
            item={item}
            viewer="student"
            onUpload={(file) => handleUpload(item.type, file)}
          />
        ))}
      </div>
    </>
  );
}