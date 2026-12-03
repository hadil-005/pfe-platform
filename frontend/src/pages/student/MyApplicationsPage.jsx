// =====================================================
// frontend/src/pages/student/MyApplicationsPage.jsx
// "Mes candidatures": follow the decisions, withdraw a pending one.
// =====================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import StudentApplicationCard from "../../components/applications/StudentApplicationCard.jsx";
import WithdrawDialog from "../../components/applications/WithdrawDialog.jsx";
import { listMyApplications } from "../../api/applications.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { STUDENT_ROUTES } from "../../config/catalogue.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { useWithdrawApplication } from "../../hooks/useWithdrawApplication.js";

export default function MyApplicationsPage() {
  usePageTitle("Mes candidatures");
  const { data, error, loading, reload } = useApiQuery(listMyApplications);
  const [notice, setNotice] = useState("");

  const withdraw = useWithdrawApplication({
    onDone: ({ application, ok }) => {
      setNotice(ok ? `Votre candidature à « ${application.subject?.title} » a été retirée.` : "");
      reload();
    },
  });

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <PageHeader title="Mes candidatures" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  const { items, quota } = data;
  const percent = Math.round((quota.used / quota.max) * 100);

  return (
    <>
      <PageHeader
        title="Mes candidatures"
        subtitle="Suivez la réponse des enseignants à vos candidatures."
        actions={<Button as={Link} to={STUDENT_ROUTES.catalogue} variant="secondary">Parcourir le catalogue</Button>}
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}
        {withdraw.error && <Alert tone="error">{withdraw.error}</Alert>}

        <Card title="Candidatures actives">
          <div className="quota">
            <div className="quota__head">
              <strong>{quota.used} candidature{quota.used > 1 ? "s" : ""} sur {quota.max}</strong>
            </div>
            <div
              className="quota__bar"
              role="progressbar"
              aria-label="Candidatures actives"
              aria-valuemin={0}
              aria-valuemax={quota.max}
              aria-valuenow={quota.used}
            >
              <div className="quota__fill" style={{ width: `${percent}%` }} />
            </div>
            <p className="text-muted">
              Une candidature est « active » tant qu'elle est en attente ou acceptée.
              Il vous en reste {quota.remaining} possible{quota.remaining > 1 ? "s" : ""}.
            </p>
          </div>
        </Card>

        {items.length === 0 ? (
          <EmptyState
            icon={Send}
            title="Vous n'avez pas encore candidaté"
            text="Parcourez le catalogue, choisissez un sujet et envoyez votre candidature."
            action={<Button as={Link} to={STUDENT_ROUTES.catalogue}>Voir le catalogue</Button>}
          />
        ) : (
          <div className="subject-grid">
            {items.map((application) => (
              <StudentApplicationCard
                key={application.id}
                application={application}
                onWithdraw={withdraw.ask}
              />
            ))}
          </div>
        )}
      </div>

      <WithdrawDialog
        pending={withdraw.pending}
        busy={withdraw.busy}
        onConfirm={withdraw.confirm}
        onCancel={withdraw.cancel}
      />
    </>
  );
}