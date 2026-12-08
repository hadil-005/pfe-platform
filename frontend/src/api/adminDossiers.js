// =====================================================
// frontend/src/api/adminDossiers.js
// Calls of the administrator's dossier tracking.
// =====================================================

import { api, apiRequest } from "./client.js";
import { DOSSIER_PAGE_SIZE } from "../config/adminDossiers.js";

const encode = (value) => encodeURIComponent(value);

export function listAdminDossiers({ q, teacher, status, missing, page }, signal) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (teacher) params.set("teacher", teacher);
  if (status) params.set("status", status);
  if (missing) params.set("missing", missing);
  params.set("page", String(page));
  params.set("limit", String(DOSSIER_PAGE_SIZE));
  return api.get(`/admin/dossiers?${params}`, { signal });
}

export const remindDossier = (assignmentId) =>
  api.post(`/admin/dossiers/${encode(assignmentId)}/remind`, {});

// A DELETE that carries the reason
export const deleteAdminDocument = (documentId, comment) =>
  apiRequest(`/admin/documents/${encode(documentId)}`, { method: "DELETE", body: { comment } });