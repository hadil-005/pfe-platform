// =====================================================
// frontend/src/components/subjects/SubjectTimeline.jsx
// Status history, most recent first. "by" (who did it) is shown
// when the API provides it (administrator view).
// =====================================================

import { SUBJECT_STATUS_INFO } from "../../config/subjects.js";
import { ROLE_LABELS } from "../../config/app.js";
import { formatDateTime } from "../../utils/format.js";

export default function SubjectTimeline({ history }) {
  return (
    <ol className="timeline">
      {[...history].reverse().map((entry, index) => (
        <li key={`${entry.at}-${index}`} className="timeline__item">
          <span className="timeline__dot" aria-hidden="true" />
          <div>
            <strong>{SUBJECT_STATUS_INFO[entry.status]?.label ?? entry.status}</strong>
            <div className="text-muted">
              {formatDateTime(entry.at)}
              {entry.by && ` · ${ROLE_LABELS[entry.by.role] ?? entry.by.role}`}
            </div>
            {entry.comment && <div className="timeline__comment">{entry.comment}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}