// =====================================================
// frontend/src/components/applications/StudentApplicationCard.jsx
// One application in the student's list.
// =====================================================

import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import ApplicationStatusBadge from "./ApplicationStatusBadge.jsx";
import { STUDENT_PAGES } from "../../config/applications.js";
import { STUDENT_ROUTES } from "../../config/catalogue.js";
import { formatDateTime } from "../../utils/format.js";

export default function StudentApplicationCard({ application, onWithdraw }) {
  const { subject } = application;

  return (
    <article className="card subject-card">
      <div className="subject-card__head">
        {subject?.open ? (
          <Link to={STUDENT_ROUTES.subject(subject.id)} className="subject-card__title">
            {subject.title}
          </Link>
        ) : (
          <span className="subject-card__title">{subject?.title ?? "Sujet indisponible"}</span>
        )}
        <ApplicationStatusBadge status={application.status} />
      </div>

      <div className="app-card__meta">
        {subject?.domain && <span>{subject.domain}</span>}
        {subject?.teacherName && <span>Enseignant : {subject.teacherName}</span>}
        <span>Envoyée le {formatDateTime(application.createdAt)}</span>
        {application.decidedAt && <span>Décision le {formatDateTime(application.decidedAt)}</span>}
      </div>

      {subject && !subject.open && (
        <p className="text-muted">Ce sujet n'est plus ouvert aux candidatures.</p>
      )}

      {application.motivation && (
        <details>
          <summary>Ma motivation</summary>
          <p className="motivation">{application.motivation}</p>
        </details>
      )}

      {application.decisionComment && (
        <p className="motivation">
          <strong>Message de l'enseignant :</strong> {application.decisionComment}
        </p>
      )}

      <div className="subject-card__actions">
        {application.status === "pending" && (
          <Button variant="secondary" size="sm" onClick={() => onWithdraw(application)}>
            Retirer ma candidature
          </Button>
        )}
        {application.status === "accepted" && (
          <Button as={Link} to={STUDENT_PAGES.project} size="sm">Voir mon projet</Button>
        )}
      </div>
    </article>
  );
}