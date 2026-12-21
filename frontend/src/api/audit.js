// =====================================================
// frontend/src/api/audit.js
// =====================================================

import { api } from "./client.js";
import { AUDIT_PAGE_SIZE } from "../config/audit.js";

export function listAuditEvents(filters, signal) {
  const params = new URLSearchParams();
  for (const key of ["q", "action", "outcome", "from", "to"]) {
    if (filters[key]) params.set(key, filters[key]);
  }
  params.set("page", String(filters.page));
  params.set("limit", String(AUDIT_PAGE_SIZE));
  return api.get(`/admin/audit/events?${params}`, { signal });
}