// =====================================================
// frontend/src/components/subjects/SubjectStatusBadge.jsx
// The colored status label of a subject.
// =====================================================

import Badge from "../ui/Badge.jsx";
import { SUBJECT_STATUS_INFO } from "../../config/subjects.js";

export default function SubjectStatusBadge({ status }) {
  const info = SUBJECT_STATUS_INFO[status];
  return <Badge tone={info?.tone ?? "neutral"}>{info?.label ?? status}</Badge>;
}