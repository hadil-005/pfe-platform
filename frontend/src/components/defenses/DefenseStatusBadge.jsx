// =====================================================
// frontend/src/components/defenses/DefenseStatusBadge.jsx
// =====================================================

import Badge from "../ui/Badge.jsx";
import { DEFENSE_STATUS_INFO } from "../../config/defenses.js";

export default function DefenseStatusBadge({ status }) {
  const info = DEFENSE_STATUS_INFO[status];
  return <Badge tone={info?.tone ?? "neutral"}>{info?.label ?? status}</Badge>;
}