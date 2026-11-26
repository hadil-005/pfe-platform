// =====================================================
// frontend/src/pages/teacher/SubjectFormPage.jsx
// Creation (mode="create") and edition (mode="edit") of a subject.
// =====================================================

import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import SubjectForm from "../../components/subjects/SubjectForm.jsx";
import { createSubject, getSubject, listSubjects, updateSubject } from "../../api/subjects.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { EDITABLE_STATUSES, TEACHER_ROUTES } from "../../config/subjects.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { EMPTY_SUBJECT, toFormValues } from "../../utils/subjectValidation.js";

export default function SubjectFormPage({ mode }) {
  const isEdit = mode === "edit";
  usePageTitle(isEdit ? "Modifier le sujet" : "Nouveau sujet");

  const { id } = useParams();
  const navigate = useNavigate();

  // Edit: load the subject. Create: load the list, only to know the remaining quota.
  const fetcher = useCallback(
    (signal) => (isEdit ? getSubject(id, signal) : listSubjects(signal)),
    [isEdit, id]
  );
  const { data, error, loading, reload } = useApiQuery(fetcher);

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");

  async function handleSubmit(payload) {
    setSubmitting(true);
    setServerError("");
    try {
      const result = isEdit ? await updateSubject(id, payload) : await createSubject(payload);
      navigate(TEACHER_ROUTES.detail(result.subject.id), {
        state: {
          notice: isEdit
            ? "Les modifications ont été enregistrées."
            : "Brouillon enregistré. Vous pourrez le soumettre à l'administration quand il sera prêt.",
        },
      });
    } catch (caught) {
      setServerError(toFrenchMessage(caught));
      setSubmitting(false);
    }
  }

  const title = isEdit ? "Modifier le sujet" : "Nouveau sujet";
  const backLink = isEdit ? TEACHER_ROUTES.detail(id) : TEACHER_ROUTES.list;

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;

  if (error) {
    return (
      <>
        <PageHeader title={title} />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem", display: "flex", gap: "0.75rem" }}>
          <Button onClick={reload}>Réessayer</Button>
          <Button as={Link} to={TEACHER_ROUTES.list} variant="secondary">Retour à mes sujets</Button>
        </div>
      </>
    );
  }

  // Create, but no free slot left
  if (!isEdit && data.quota.remaining === 0) {
    return (
      <>
        <PageHeader title={title} />
        <Alert tone="info">
          Vous avez atteint le nombre maximal de sujets pour cette année universitaire.
          Supprimez un brouillon pour en créer un nouveau.
        </Alert>
        <div style={{ marginTop: "1rem" }}>
          <Button as={Link} to={TEACHER_ROUTES.list} variant="secondary">Retour à mes sujets</Button>
        </div>
      </>
    );
  }

  // Edit, but the subject can no longer be modified
  if (isEdit && !EDITABLE_STATUSES.includes(data.subject.status)) {
    return (
      <>
        <PageHeader title={title} />
        <Alert tone="info">
          Ce sujet ne peut plus être modifié : seuls les brouillons et les sujets « à modifier »
          sont modifiables.
        </Alert>
        <div style={{ marginTop: "1rem" }}>
          <Button as={Link} to={TEACHER_ROUTES.detail(id)} variant="secondary">Retour au sujet</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={title}
        subtitle={isEdit ? data.subject.title : "Remplissez la fiche descriptive de votre sujet."}
      />
      <SubjectForm
        initialValues={isEdit ? toFormValues(data.subject) : EMPTY_SUBJECT}
        submitLabel={isEdit ? "Enregistrer les modifications" : "Enregistrer le brouillon"}
        submitting={submitting}
        serverError={serverError}
        cancelTo={backLink}
        onSubmit={handleSubmit}
      />
    </>
  );
}