// =====================================================
// frontend/src/components/applications/ApplyPanel.jsx
// The "Candidature" card of a catalogue subject. It shows the right thing:
//   already applied (pending / accepted / refused) -> the state
//   already assigned elsewhere / subject full / limit reached -> why not
//   otherwise -> the application form
// These checks only guide the student: the BACKEND enforces every rule.
// =====================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import Spinner from "../ui/Spinner.jsx";
import TextAreaField from "../ui/TextAreaField.jsx";
import ApplicationStatusBadge from "./ApplicationStatusBadge.jsx";
import WithdrawDialog from "./WithdrawDialog.jsx";
import { applyToSubject, getMyAssignment, listMyApplications } from "../../api/applications.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { MOTIVATION_MAX_LENGTH, STUDENT_PAGES } from "../../config/applications.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { useWithdrawApplication } from "../../hooks/useWithdrawApplication.js";
import { formatDateTime } from "../../utils/format.js";

export default function ApplyPanel({ subject }) {
  const applications = useApiQuery(listMyApplications);
  const project = useApiQuery(getMyAssignment);

  const [motivation, setMotivation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const withdraw = useWithdrawApplication({
    onDone: ({ ok }) => {
      setNotice(ok ? "Votre candidature a été retirée." : "");
      applications.reload();
    },
  });

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setNotice("");
    setSubmitting(true);
    try {
      await applyToSubject(subject.id, motivation.trim());
      setMotivation("");
      setNotice("Votre candidature a bien été envoyée à l'enseignant.");
    } catch (caught) {
      setFormError(toFrenchMessage(caught));
    } finally {
      setSubmitting(false);
      applications.reload(); // always show the real state
    }
  }

  // ----- Loading and errors -----
  if ((applications.loading && !applications.data) || (project.loading && !project.data)) {
    return <Card title="Candidature"><Spinner /></Card>;
  }
  if (applications.error || project.error) {
    return (
      <Card title="Candidature">
        <Alert tone="error">{toFrenchMessage(applications.error ?? project.error)}</Alert>
        <div>
          <Button onClick={() => { applications.reload(); project.reload(); }}>Réessayer</Button>
        </div>
      </Card>
    );
  }

  // ----- Which situation? -----
  const mine = applications.data.items.find((item) => item.subject?.id === subject.id);
  const { quota } = applications.data;
  const assigned = project.data.assignment;

  let content;
  if (mine?.status === "pending") {
    content = (
      <>
        <div><ApplicationStatusBadge status="pending" /></div>
        <p>Votre candidature a été envoyée le {formatDateTime(mine.createdAt)}. L'enseignant doit encore répondre.</p>
        {mine.motivation && <p className="motivation">{mine.motivation}</p>}
        <div>
          <Button variant="secondary" onClick={() => withdraw.ask(mine)}>Retirer ma candidature</Button>
        </div>
      </>
    );
  } else if (mine?.status === "accepted") {
    content = (
      <>
        <div><ApplicationStatusBadge status="accepted" /></div>
        <Alert tone="success">Félicitations : vous êtes affecté à ce sujet.</Alert>
        {mine.decisionComment && <p className="motivation">{mine.decisionComment}</p>}
        <div><Button as={Link} to={STUDENT_PAGES.project}>Voir mon projet</Button></div>
      </>
    );
  } else if (mine?.status === "refused") {
    content = (
      <>
        <div><ApplicationStatusBadge status="refused" /></div>
        <Alert tone="error">Votre candidature à ce sujet a été refusée. Elle ne peut pas être renouvelée.</Alert>
        {mine.decisionComment && <p className="motivation">{mine.decisionComment}</p>}
      </>
    );
  } else if (assigned) {
    content = (
      <>
        <Alert tone="info">
          Vous avez déjà un projet affecté : vous ne pouvez plus candidater à d'autres sujets.
        </Alert>
        <div><Button as={Link} to={STUDENT_PAGES.project} variant="secondary">Voir mon projet</Button></div>
      </>
    );
  } else if (subject.placesLeft === 0) {
    content = <Alert tone="info">Ce sujet est complet : il n'accepte plus de candidature.</Alert>;
  } else if (quota.remaining === 0) {
    content = (
      <>
        <Alert tone="info">
          Vous avez atteint le maximum de {quota.max} candidatures actives. Retirez-en une pour
          pouvoir candidater à ce sujet.
        </Alert>
        <div><Button as={Link} to={STUDENT_PAGES.applications} variant="secondary">Mes candidatures</Button></div>
      </>
    );
  } else {
    content = (
      <form className="form" onSubmit={handleSubmit} noValidate>
        {mine?.status === "withdrawn" && (
          <Alert tone="info">Vous aviez retiré votre candidature : vous pouvez la renouveler.</Alert>
        )}
        <TextAreaField
          label="Votre motivation (facultatif)"
          maxLength={MOTIVATION_MAX_LENGTH}
          value={motivation}
          onChange={(event) => setMotivation(event.target.value)}
          hint="Expliquez à l'enseignant pourquoi ce sujet vous intéresse."
        />
        <Button type="submit" icon={Send} disabled={submitting}>
          {submitting ? "Envoi…" : "Envoyer ma candidature"}
        </Button>
        <p className="text-muted">
          Candidatures actives : {quota.used} sur {quota.max}.
        </p>
      </form>
    );
  }

  return (
    <Card title="Candidature">
      {notice && <Alert tone="success">{notice}</Alert>}
      {formError && <Alert tone="error">{formError}</Alert>}
      {withdraw.error && <Alert tone="error">{withdraw.error}</Alert>}
      {content}
      <WithdrawDialog
        pending={withdraw.pending}
        busy={withdraw.busy}
        onConfirm={withdraw.confirm}
        onCancel={withdraw.cancel}
      />
    </Card>
  );
}