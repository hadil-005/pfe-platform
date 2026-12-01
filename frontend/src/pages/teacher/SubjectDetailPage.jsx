// =====================================================
// frontend/src/pages/teacher/SubjectDetailPage.jsx
// One subject: all its fields, status, the administration's
// comment, history, and the actions allowed by its status.
// =====================================================

import { useCallback, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Pencil, Send, Trash2 } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import SubjectConfirmDialog from "../../components/subjects/SubjectConfirmDialog.jsx";
import SubjectStatusBadge from "../../components/subjects/SubjectStatusBadge.jsx";
import { getSubject } from "../../api/subjects.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import {
  DELETABLE_STATUSES, EDITABLE_STATUSES, SUBJECT_STATUS_INFO, TEACHER_ROUTES,
} from "../../config/subjects.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { useSubjectActions } from "../../hooks/useSubjectActions.js";
import { formatDateTime } from "../../utils/format.js";

export default function SubjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const fetcher = useCallback((signal) => getSubject(id, signal), [id]);
  const { data, error, loading, reload } = useApiQuery(fetcher);
  const [notice, setNotice] = useState(location.state?.notice ?? "");

  usePageTitle(data?.subject?.title ?? "Sujet");

  const actions = useSubjectActions({
    onDone: ({ type, subject, ok }) => {
      if (ok && type === "delete") {
        navigate(TEACHER_ROUTES.list, {
          replace: true,
          state: { notice: `Le brouillon « ${subject.title} » a été supprimé.` },
        });
        return;
      }
      setNotice(ok ? "Le sujet a été soumis à l'administration." : "");
      reload();
    },
  });

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;

  if (error) {
    const notFound = error.status === 404;
    return (
      <>
        <PageHeader title={notFound ? "Sujet introuvable" : "Sujet"} />
        <Alert tone="error">
          {notFound ? "Ce sujet n'existe pas ou ne vous appartient pas." : toFrenchMessage(error)}
        </Alert>
        <div style={{ marginTop: "1rem", display: "flex", gap: "0.75rem" }}>
          {!notFound && <Button onClick={reload}>Réessayer</Button>}
          <Button as={Link} to={TEACHER_ROUTES.list} variant="secondary">Retour à mes sujets</Button>
        </div>
      </>
    );
  }

  const { subject } = data;
  const info = SUBJECT_STATUS_INFO[subject.status];
  const canEdit = EDITABLE_STATUSES.includes(subject.status);
  const canDelete = DELETABLE_STATUSES.includes(subject.status);

  return (
    <>
      <PageHeader
        title={subject.title}
        subtitle={`Année universitaire ${subject.academicYear}`}
        actions={<SubjectStatusBadge status={subject.status} />}
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}
        {actions.error && <Alert tone="error">{actions.error}</Alert>}

        {subject.status === "to_modify" && (
          <Alert tone="warning">
            <strong>Modifications demandées par l'administration.</strong>
            <br />
            {subject.reviewComment}
          </Alert>
        )}
        {subject.status === "refused" && (
          <Alert tone="error">
            <strong>Sujet refusé.</strong>
            <br />
            {subject.reviewComment}
          </Alert>
        )}

        <div className="detail-layout">
          <Card title="Fiche du sujet">
            <dl className="detail-list">
              <div><dt>Domaine</dt><dd>{subject.domain ?? "Non précisé"}</dd></div>
              <div><dt>Description</dt><dd>{subject.description}</dd></div>
              <div><dt>Problématique</dt><dd>{subject.problem}</dd></div>
              <div><dt>Objectifs et résultats attendus</dt><dd>{subject.objectives}</dd></div>
              <div>
                <dt>Technologies, outils ou méthodes</dt>
                <dd>
                  {subject.technologies.length > 0 ? (
                    <ul className="chips">
                      {subject.technologies.map((tech) => <li key={tech} className="chip">{tech}</li>)}
                    </ul>
                  ) : (
                    "Aucune"
                  )}
                </dd>
              </div>
              {subject.prerequisites && (
                <div><dt>Compétences préalables</dt><dd>{subject.prerequisites}</dd></div>
              )}
              {subject.constraints && (
                <div><dt>Conditions particulières</dt><dd>{subject.constraints}</dd></div>
              )}
              <div>
                <dt>Étudiants pouvant être affectés</dt>
                <dd>{subject.maxStudents}</dd>
              </div>
            </dl>
          </Card>

          <div className="stack">
            <Card title="Statut">
              <SubjectStatusBadge status={subject.status} />
              <p className="text-muted">{info?.help}</p>
              <div className="subject-card__actions">
                {canEdit && (
                  <Button as={Link} to={TEACHER_ROUTES.edit(subject.id)} variant="secondary" size="sm" icon={Pencil}>
                    Modifier
                  </Button>
                )}
                {canEdit && (
                  <Button size="sm" icon={Send} onClick={() => actions.ask("submit", subject)}>
                    Soumettre
                  </Button>
                )}
                {canDelete && (
                  <Button variant="ghost" size="sm" icon={Trash2} onClick={() => actions.ask("delete", subject)}>
                    Supprimer
                  </Button>
                )}
              </div>
            </Card>

            <Card title="Historique">
              <ol className="timeline">
                {[...subject.history].reverse().map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className="timeline__item">
                    <span className="timeline__dot" aria-hidden="true" />
                    <div>
                      <strong>{SUBJECT_STATUS_INFO[entry.status]?.label ?? entry.status}</strong>
                      <div className="text-muted">{formatDateTime(entry.at)}</div>
                      {entry.comment && <div className="timeline__comment">{entry.comment}</div>}
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>

        <div>
          <Button as={Link} to={TEACHER_ROUTES.list} variant="ghost" icon={ArrowLeft}>
            Retour à mes sujets
          </Button>
        </div>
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