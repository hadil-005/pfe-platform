// =====================================================
// frontend/src/components/assignments/AssignmentStatusBadge.jsx
// "Affecté" (green), "En attente" (amber), "Non affecté" (red).
// =====================================================

import Badge from "../ui/Badge.jsx";
import { ASSIGNMENT_STATUS_INFO } from "../../config/assignments.js";

export default function AssignmentStatusBadge({ status }) {
  const info = ASSIGNMENT_STATUS_INFO[status];
  return <Badge tone={info?.tone ?? "neutral"}>{info?.label ?? status}</Badge>;
}