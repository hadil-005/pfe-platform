// =====================================================
// frontend/src/pages/teacher/TeacherApplicationsPage.jsx
// "Candidatures": the applications received for the teacher's subjects.
// Filters (status tab, subject, page) live in the address of the page.
// =====================================================

import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Inbox } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import CommentDialog from "../../components/ui/CommentDialog.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import TeacherApplicationCard from "../../components/applications/TeacherApplicationCard.jsx";
import {
  acceptApplication, listTeacherApplications, refuseApplication,
} from "../../api/teacherApplications.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import {
  COMMENT_MAX_LENGTH, TEACHER_PAGE_SIZE, TEACHER_TABS,
} from "../../config/applications.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

// Texts of the two decision windows (the comment is optional in both)
const DIALOGS = {
  accept: {
    title: "Accepter cette candidature",
    label: "Message à l'étudiant (facultatif)",
    hint: "Il le verra avec votre décision.",
    confirmLabel: "Accepter et affecter",
    tone: "primary",
  },
  refuse: {
    title: "Refuser cette candidature",
    label: "Motif du refus (facultatif)",
    hint: "Un motif aide l'étudiant à comprendre votre décision.",
    confirmLabel: "Refuser la candidature",
    tone: "danger",
  },
};

export default function TeacherApplicationsPage() {
  usePageTitle("Candidatures");

  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TEACHER_TABS.find((item) => item.key === searchParams.get("tab")) ?? TEACHER_TABS[0];
  const rawSubject = searchParams.get("subject") ?? "";
  const subjectId = OBJECT_ID.test(rawSubject) ? rawSubject : "";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  const fetcher = useCallback(
    (signal) =>
      listTeacherApplications(
        { status: tab.status, subject: subjectId, page, limit: TEACHER_PAGE_SIZE }, signal
      ),
    [tab, subjectId, page]
  );
  const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });

  const [pending, setPending] = useState(null); // { type: "accept" | "refuse", application }
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  // Writes the filters in the address (empty values and defaults are left out)
  function setFilters({ tab: nextTab = tab.key, subject = subjectId, page: nextPage = 1 }) {
    const next = new URLSearchParams();
    if (nextTab !== TEACHER_TABS[0].key) next.set("tab", nextTab);
    if (subject) next.set("subject", subject);
    if (nextPage > 1) next.set("page", String(nextPage));
    setSearchParams(next);
  }

  async function run(comment) {
    const { type, application } = pending;
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      if (type === "accept") await acceptApplication(application.id, comment);
      else await refuseApplication(application.id, comment);
      setNotice(
        type === "accept"
          ? `${application.student.name} est affecté(e) à « ${application.subject.title} ».`
          : `La candidature de ${application.student.name} a été refusée.`
      );
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      setBusy(false);
      setPending(null);
      reload(); // always show the real state (a place may have been taken...)
    }
  }

  const dialog = DIALOGS[pending?.type] ?? DIALOGS.accept;
  const dialogDescription = pending
    ? pending.type === "accept"
      ? `Vous allez affecter ${pending.application.student.name} au sujet « ${pending.application.subject.title} ». Ses autres candidatures en attente seront retirées automatiquement.`
      : `La candidature de ${pending.application.student.name} sera refusée.`
    : "";

  return (
    <>
      <PageHeader
        title="Candidatures"
        subtitle="Examinez les candidatures reçues pour vos sujets, puis acceptez ou refusez."
      />

      <div className="stack">
        {notice && <Alert tone="success">{notice}</Alert>}
        {actionError && <Alert tone="error">{actionError}</Alert>}

        {error && (
          <>
            <Alert tone="error">{toFrenchMessage(error)}</Alert>
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <Button onClick={reload}>Réessayer</Button>
              {(subjectId || tab.key !== TEACHER_TABS[0].key) && (
                <Button variant="secondary" onClick={() => setSearchParams(new URLSearchParams())}>
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          </>
        )}

        {!data && !error && <div className="page-loading"><Spinner /></div>}

        {data && (
          <>
            <Card title="Mes sujets">
              {data.subjects.length === 0 ? (
                <Alert tone="info">
                  Aucun de vos sujets n'est encore validé. Les candidatures apparaîtront ici dès leur publication.
                </Alert>
              ) : (
                <div className="subject-rows">
                  <div className={`subject-row${subjectId ? "" : " is-selected"}`}>
                    <button type="button" className="link-button" onClick={() => setFilters({ subject: "" })}>
                      Tous les sujets
                    </button>
                  </div>
                  {data.subjects.map((subject) => (
                    <div key={subject.id} className={`subject-row${subject.id === subjectId ? " is-selected" : ""}`}>
                      <div className="subject-row__info">
                        <button type="button" className="link-button" onClick={() => setFilters({ subject: subject.id })}>
                          {subject.title}
                        </button>
                        {subject.status === "closed" && <Badge tone="neutral">Clôturé</Badge>}
                      </div>
                      <div className="subject-row__info">
                        <Badge tone={subject.placesLeft === 0 ? "danger" : "success"}>
                          {subject.placesLeft === 0
                            ? "Complet"
                            : `${subject.placesLeft} place${subject.placesLeft > 1 ? "s" : ""} restante${subject.placesLeft > 1 ? "s" : ""} sur ${subject.maxStudents}`}
                        </Badge>
                        {subject.pendingCount > 0 && (
                          <Badge tone="warning">{subject.pendingCount} en attente</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <div className="tabs" role="group" aria-label="Filtrer par statut">
              {TEACHER_TABS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="tab"
                  aria-pressed={item.key === tab.key}
                  onClick={() => setFilters({ tab: item.key })}
                >
                  {item.label}
                  <span className="tab__count">{item.status ? data.counts[item.status] : data.counts.all}</span>
                </button>
              ))}
            </div>

            <div className={`catalogue-results${loading ? " is-loading" : ""}`} aria-busy={loading}>
              {data.items.length === 0 ? (
                <EmptyState
                  icon={Inbox}
                  title="Aucune candidature ici"
                  text={tab.key === "pending"
                    ? "Aucune candidature n'attend votre réponse pour le moment."
                    : "Aucune candidature ne correspond à ce filtre."}
                />
              ) : (
                <div className="stack">
                  {data.items.map((application) => (
                    <TeacherApplicationCard
                      key={application.id}
                      application={application}
                      subjectInfo={data.subjects.find((subject) => subject.id === application.subject?.id)}
                      onAccept={(target) => setPending({ type: "accept", application: target })}
                      onRefuse={(target) => setPending({ type: "refuse", application: target })}
                    />
                  ))}
                </div>
              )}
              <Pagination page={data.page} pages={data.pages} onChange={(value) => setFilters({ page: value })} />
            </div>
          </>
        )}
      </div>

      <CommentDialog
        open={Boolean(pending)}
        busy={busy}
        title={dialog.title}
        description={dialogDescription}
        label={dialog.label}
        hint={dialog.hint}
        confirmLabel={dialog.confirmLabel}
        tone={dialog.tone}
        minLength={0}
        maxLength={COMMENT_MAX_LENGTH}
        onConfirm={run}
        onCancel={() => { if (!busy) setPending(null); }}
      />
    </>
  );
}