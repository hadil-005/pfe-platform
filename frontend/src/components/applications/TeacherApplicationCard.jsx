// =====================================================
// frontend/src/components/applications/TeacherApplicationCard.jsx
// One application received by a teacher: the student's information,
// the motivation, and the decision buttons (pending applications only).
// subjectInfo = { status, placesLeft } of the subject, from the API.
// =====================================================

import { Check, X } from "lucide-react";
import Button from "../ui/Button.jsx";
import ApplicationStatusBadge from "./ApplicationStatusBadge.jsx";
import { formatDateTime } from "../../utils/format.js";

export default function TeacherApplicationCard({ application, subjectInfo, onAccept, onRefuse }) {
  const { student, subject } = application;
  const isPending = application.status === "pending";

  // Same logic as the backend, to avoid proposing an impossible action
  let blockedReason = "";
  if (isPending && subjectInfo?.status !== "validated") blockedReason = "Ce sujet est clôturé : vous ne pouvez plus accepter de candidature.";
  else if (isPending && subjectInfo?.placesLeft === 0) blockedReason = "Ce sujet est complet : vous ne pouvez plus accepter de candidature.";

  return (
    <article className="card subject-card">
      <div className="subject-card__head">
        <div>
          <h3>{student?.name ?? "Étudiant"}</h3>
          <p className="text-muted">Pour : {subject?.title}</p>
        </div>
        <ApplicationStatusBadge status={application.status} />
      </div>

      {student && (
        <div className="app-card__meta">
          <span>N° {student.studentNumber}</span>
          <span>{student.formation} · {student.specialty} · Groupe {student.group}</span>
          <span>{student.email}</span>
        </div>
      )}
      <div className="app-card__meta">
        <span>Reçue le {formatDateTime(application.createdAt)}</span>
        {application.decidedAt && <span>Décision le {formatDateTime(application.decidedAt)}</span>}
      </div>

      {application.motivation
        ? <p className="motivation">{application.motivation}</p>
        : <p className="text-muted">L'étudiant n'a pas rédigé de motivation.</p>}

      {application.decisionComment && (
        <p className="motivation"><strong>Votre message :</strong> {application.decisionComment}</p>
      )}

      {blockedReason && <p className="text-muted">{blockedReason}</p>}

      {isPending && (
        <div className="subject-card__actions">
          <Button size="sm" icon={Check} disabled={Boolean(blockedReason)} onClick={() => onAccept(application)}>
            Accepter
          </Button>
          <Button variant="secondary" size="sm" icon={X} onClick={() => onRefuse(application)}>
            Refuser
          </Button>
        </div>
      )}
    </article>
  );
}