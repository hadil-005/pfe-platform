// =====================================================
// frontend/src/pages/teacher/TeacherSubjectsPage.jsx
// "Mes sujets": quota + list of the teacher's subjects.
// =====================================================

import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Lightbulb, Plus } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import QuotaIndicator from "../../components/subjects/QuotaIndicator.jsx";
import SubjectCard from "../../components/subjects/SubjectCard.jsx";
import SubjectConfirmDialog from "../../components/subjects/SubjectConfirmDialog.jsx";
import { listSubjects } from "../../api/subjects.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { TEACHER_ROUTES } from "../../config/subjects.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { useSubjectActions } from "../../hooks/useSubjectActions.js";

export default function TeacherSubjectsPage() {
  usePageTitle("Mes sujets");
  const location = useLocation();
  const { data, error, loading, reload } = useApiQuery(listSubjects);
  const [notice, setNotice] = useState(location.state?.notice ?? "");

  const actions = useSubjectActions({
    onDone: ({ type, subject, ok }) => {
      if (ok) {
        setNotice(
          type === "submit"
            ? `« ${subject.title} » a été soumis à l'administration.`
            : `Le brouillon « ${subject.title} » a été supprimé.`
        );
      } else {
        setNotice("");
      }
      reload();
    },
  });

  if (loading && !data) {
    return <div className="page-loading"><Spinner /></div>;
  }
  if (error) {
    return (
      <>
        <PageHeader title="Mes sujets" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  const { items, quota } = data;
  const canCreate = quota.remaining > 0;

  return (
    <>
      <PageHeader
        title="Mes sujets"
        subtitle="Proposez les sujets de PFE que vous souhaitez encadrer cette année."
        actions={
          canCreate ? (
            <Button as={Link} to={TEACHER_ROUTES.create} icon={Plus}>Nouveau sujet</Button>
          ) : (
            <Button icon={Plus} disabled title="Vous avez atteint le nombre maximal de sujets">
              Nouveau sujet
            </Button>
          )
        }
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}
        {actions.error && <Alert tone="error">{actions.error}</Alert>}

        <Card title="Mon quota de sujets">
          <QuotaIndicator quota={quota} />
        </Card>

        {items.length === 0 ? (
          <EmptyState
            icon={Lightbulb}
            title="Vous n'avez pas encore proposé de sujet"
            text="Créez un brouillon, complétez-le, puis soumettez-le à l'administration pour validation."
            action={<Button as={Link} to={TEACHER_ROUTES.create} icon={Plus}>Créer mon premier sujet</Button>}
          />
        ) : (
          <div className="subject-grid">
            {items.map((subject) => (
              <SubjectCard
                key={subject.id}
                subject={subject}
                onSubmit={(target) => actions.ask("submit", target)}
                onDelete={(target) => actions.ask("delete", target)}
              />
            ))}
          </div>
        )}
      </div>

      <SubjectConfirmDialog
        pending={actions.pending}
        busy={actions.busy}
        onConfirm={actions.confirm}
        onCancel={actions.cancel}
      />
    </>
  );
}