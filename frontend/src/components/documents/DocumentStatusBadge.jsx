// =====================================================
// frontend/src/components/documents/DocumentStatusBadge.jsx
// "Déposé" (green) or "Manquant" (amber).
// =====================================================

import Badge from "../ui/Badge.jsx";

export default function DocumentStatusBadge({ status }) {
  return status === "present"
    ? <Badge tone="success">Déposé</Badge>
    : <Badge tone="warning">Manquant</Badge>;
}