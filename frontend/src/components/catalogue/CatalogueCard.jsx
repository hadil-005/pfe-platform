// =====================================================
// frontend/src/components/catalogue/CatalogueCard.jsx
// One subject of the catalogue. "linkState" carries the current
// filters to the detail page, so its "Back" link can restore them.
// =====================================================

import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import PlacesBadge from "./PlacesBadge.jsx";
import { STUDENT_ROUTES } from "../../config/catalogue.js";

export default function CatalogueCard({ subject, linkState }) {
  const to = STUDENT_ROUTES.subject(subject.id);

  return (
    <article className="card subject-card">
      <div className="subject-card__head">
        <Link to={to} state={linkState} className="subject-card__title">
          {subject.title}
        </Link>
        <PlacesBadge placesLeft={subject.placesLeft} />
      </div>

      {subject.domain && <div><Badge tone="primary">{subject.domain}</Badge></div>}

      <p className="subject-card__excerpt">{subject.summary}</p>

      {subject.technologies.length > 0 && (
        <ul className="chips" aria-label="Technologies">
          {subject.technologies.map((tech) => (
            <li key={tech} className="chip">{tech}</li>
          ))}
        </ul>
      )}

      {subject.teacher && (
        <p className="card-meta">
          <GraduationCap size={16} aria-hidden="true" />
          <span>{subject.teacher.name}</span>
        </p>
      )}

      <div className="subject-card__actions">
        <Button as={Link} to={to} state={linkState} variant="secondary" size="sm">
          Voir le sujet
        </Button>
      </div>
    </article>
  );
}