// =====================================================
// frontend/src/api/adminSubjects.js
// Calls to the administrator's subject routes.
// =====================================================

import { api } from "./client.js";

const BASE = "/admin/subjects";
const encode = (id) => encodeURIComponent(id); // the id is never trusted

// statuses: array of statuses, or null for "all"
export function listAdminSubjects({ statuses, page, limit }, signal) {
  const params = new URLSearchParams();
  if (statuses?.length) params.set("status", statuses.join(","));
  params.set("page", String(page));
  params.set("limit", String(limit));
  return api.get(`${BASE}?${params}`, { signal });
}

export const getAdminSubject = (id, signal) => api.get(`${BASE}/${encode(id)}`, { signal });

// actionPath: "start-review" | "request-changes" | "validate" | "refuse" | "close"
export const runSubjectAction = (id, actionPath, comment) =>
  api.post(`${BASE}/${encode(id)}/${actionPath}`, comment ? { comment } : {});