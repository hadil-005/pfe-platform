// =====================================================
// frontend/src/components/applications/ApplicationStatusBadge.jsx
// The colored status label of an application.
// =====================================================

import Badge from "../ui/Badge.jsx";
import { APPLICATION_STATUS_INFO } from "../../config/applications.js";

export default function ApplicationStatusBadge({ status }) {
  const info = APPLICATION_STATUS_INFO[status];
  return <Badge tone={info?.tone ?? "neutral"}>{info?.label ?? status}</Badge>;
}