// =====================================================
// frontend/src/components/subjects/SubjectCard.jsx
// One subject in the list, with the actions allowed by its status.
// =====================================================

import { Link } from "react-router-dom";
import { Pencil, Send, Trash2 } from "lucide-react";
import Button from "../ui/Button.jsx";
import SubjectStatusBadge from "./SubjectStatusBadge.jsx";
import {
  EDITABLE_STATUSES, DELETABLE_STATUSES, SUBJECT_STATUS_INFO, TEACHER_ROUTES,
} from "../../config/subjects.js";

export default function SubjectCard({ subject, onSubmit, onDelete }) {
  const canEdit = EDITABLE_STATUSES.includes(subject.status);
  const canDelete = DELETABLE_STATUSES.includes(subject.status);

  return (
    <article className="card subject-card">
      <div className="subject-card__head">
        <Link to={TEACHER_ROUTES.detail(subject.id)} className="subject-card__title">
          {subject.title}
        </Link>
        <SubjectStatusBadge status={subject.status} />
      </div>

      <p className="subject-card__excerpt">{subject.description}</p>

      {subject.technologies.length > 0 && (
        <ul className="chips" aria-label="Technologies">
          {subject.technologies.map((tech) => (
            <li key={tech} className="chip">{tech}</li>
          ))}
        </ul>
      )}

      {subject.status === "to_modify" && (
        <p className="text-muted">{SUBJECT_STATUS_INFO.to_modify.help}</p>
      )}

      <div className="subject-card__actions">
        <Button as={Link} to={TEACHER_ROUTES.detail(subject.id)} variant="secondary" size="sm">
          Voir
        </Button>
        {canEdit && (
          <Button as={Link} to={TEACHER_ROUTES.edit(subject.id)} variant="secondary" size="sm" icon={Pencil}>
            Modifier
          </Button>
        )}
        {canEdit && (
          <Button size="sm" icon={Send} onClick={() => onSubmit(subject)}>
            Soumettre
          </Button>
        )}
        {canDelete && (
          <Button variant="ghost" size="sm" icon={Trash2} onClick={() => onDelete(subject)}>
            Supprimer
          </Button>
        )}
      </div>
    </article>
  );
}