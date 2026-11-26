// =====================================================
// frontend/src/pages/admin/AdminSubjectReviewPage.jsx
// Review of one subject: its sheet, the teacher, the history, and the
// decisions allowed by the current status. The BACKEND decides what is
// really allowed (workflow table): these buttons only follow it.
// =====================================================

import { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Archive, ArrowLeft, Check, MessageSquare, Play, X } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import CommentDialog from "../../components/ui/CommentDialog.jsx";
import ConfirmDialog from "../../components/ui/ConfirmDialog.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import SubjectSheet from "../../components/subjects/SubjectSheet.jsx";
import SubjectStatusBadge from "../../components/subjects/SubjectStatusBadge.jsx";
import SubjectTimeline from "../../components/subjects/SubjectTimeline.jsx";
import { getAdminSubject, runSubjectAction } from "../../api/adminSubjects.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import {
  ADMIN_ROUTES, ADMIN_STATUS_HELP, COMMENT_DIALOGS, COMMENT_LIMITS, SUBJECT_ACTIONS,
} from "../../config/adminSubjects.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDateTime } from "../../utils/format.js";

const COMMENT_ACTIONS = ["request_changes", "refuse"]; // need a written reason
const CONFIRM_ACTIONS = ["validate", "close"];          // need a confirmation

export default function AdminSubjectReviewPage() {
  const { id } = useParams();
  const fetcher = useCallback((signal) => getAdminSubject(id, signal), [id]);
  const { data, error, loading, reload } = useApiQuery(fetcher);

  const [pending, setPending] = useState(null); // action waiting for a confirmation
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  usePageTitle(data?.subject?.title ?? "Examen d'un sujet");

  async function run(action, comment) {
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      await runSubjectAction(id, SUBJECT_ACTIONS[action].path, comment);
      setNotice(SUBJECT_ACTIONS[action].success);
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      setBusy(false);
      setPending(null);
      reload(); // always show the real state (it may have changed)
    }
  }

  const cancelDialog = () => {
    if (!busy) setPending(null);
  };

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;

  if (error) {
    const notFound = error.status === 404;
    return (
      <>
        <PageHeader title={notFound ? "Sujet introuvable" : "Examen d'un sujet"} />
        <Alert tone="error">
          {notFound ? "Ce sujet n'existe pas ou n'est pas encore soumis." : toFrenchMessage(error)}
        </Alert>
        <div style={{ marginTop: "1rem", display: "flex", gap: "0.75rem" }}>
          {!notFound && <Button onClick={reload}>Réessayer</Button>}
          <Button as={Link} to={ADMIN_ROUTES.list} variant="secondary">Retour à la liste</Button>
        </div>
      </>
    );
  }

  const { subject } = data;
  const commentConfig = COMMENT_DIALOGS[pending] ?? COMMENT_DIALOGS.request_changes;
  const confirmIsClose = pending === "close";

  return (
    <>
      <PageHeader
        title={subject.title}
        subtitle={subject.teacher ? `Proposé par ${subject.teacher.name}` : "Enseignant inconnu"}
        actions={<SubjectStatusBadge status={subject.status} />}
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}
        {actionError && <Alert tone="error">{actionError}</Alert>}

        {subject.reviewComment && ["to_modify", "refused"].includes(subject.status) && (
          <Alert tone={subject.status === "refused" ? "error" : "warning"}>
            <strong>{subject.status === "refused" ? "Motif du refus" : "Modifications demandées"}</strong>
            <br />
            {subject.reviewComment}
          </Alert>
        )}

        <div className="detail-layout">
          <SubjectSheet subject={subject} />

          <div className="stack">
            <Card title="Décision">
              <SubjectStatusBadge status={subject.status} />
              <p className="text-muted">{ADMIN_STATUS_HELP[subject.status]}</p>
              {subject.reviewedAt && (
                <p className="text-muted">Dernière décision : {formatDateTime(subject.reviewedAt)}</p>
              )}

              <div className="decision-actions">
                {subject.status === "submitted" && (
                  <Button icon={Play} disabled={busy} onClick={() => run("start_review")}>
                    Commencer la vérification
                  </Button>
                )}
                {subject.status === "under_review" && (
                  <>
                    <Button icon={Check} disabled={busy} onClick={() => setPending("validate")}>
                      Valider le sujet
                    </Button>
                    <Button variant="secondary" icon={MessageSquare} disabled={busy} onClick={() => setPending("request_changes")}>
                      Demander des modifications
                    </Button>
                    <Button variant="danger" icon={X} disabled={busy} onClick={() => setPending("refuse")}>
                      Refuser le sujet
                    </Button>
                  </>
                )}
                {subject.status === "validated" && (
                  <Button variant="secondary" icon={Archive} disabled={busy} onClick={() => setPending("close")}>
                    Clôturer le sujet
                  </Button>
                )}
              </div>
            </Card>

            {subject.teacher && (
              <Card title="Enseignant">
                <p><strong>{subject.teacher.name}</strong></p>
                <p className="text-muted">{subject.teacher.email}</p>
                {subject.teacher.department && <p className="text-muted">{subject.teacher.department}</p>}
              </Card>
            )}

            <Card title="Historique">
              <SubjectTimeline history={subject.history} />
            </Card>
          </div>
        </div>

        <div>
          <Button as={Link} to={ADMIN_ROUTES.list} variant="ghost" icon={ArrowLeft}>
            Retour à la liste
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={CONFIRM_ACTIONS.includes(pending)}
        busy={busy}
        title={confirmIsClose ? "Clôturer ce sujet ?" : "Valider ce sujet ?"}
        confirmLabel={confirmIsClose ? "Clôturer" : "Valider et publier"}
        onConfirm={() => run(pending)}
        onCancel={cancelDialog}
      >
        {confirmIsClose ? (
          <p>« {subject.title} » ne sera plus ouvert aux candidatures des étudiants.</p>
        ) : (
          <p>« {subject.title} » sera publié et visible par les étudiants, qui pourront candidater.</p>
        )}
      </ConfirmDialog>

      <CommentDialog
        open={COMMENT_ACTIONS.includes(pending)}
        busy={busy}
        title={commentConfig.title}
        description={commentConfig.description}
        label={commentConfig.label}
        hint={commentConfig.hint}
        confirmLabel={commentConfig.confirmLabel}
        tone={commentConfig.tone}
        minLength={COMMENT_LIMITS.min}
        maxLength={COMMENT_LIMITS.max}
        onConfirm={(comment) => run(pending, comment)}
        onCancel={cancelDialog}
      />
    </>
  );
}