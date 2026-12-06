// =====================================================
// frontend/src/api/adminAssignments.js
// Calls to the administrator's assignment routes.
// =====================================================

import { api, apiDownload } from "./client.js";
import { REPORT_PAGE_SIZE, SUBJECTS_PAGE_SIZE } from "../config/assignments.js";

const BASE = "/admin/assignments";

// Only the filters that are filled in are sent
function toParams(filters, keys) {
  const params = new URLSearchParams();
  for (const key of keys) {
    if (filters[key]) params.set(key, filters[key]);
  }
  return params;
}
const STUDENT_KEYS = ["q", "formation", "specialty", "group", "teacher", "status"];

export function getAssignmentReport(filters, signal) {
  const params = toParams(filters, STUDENT_KEYS);
  params.set("page", String(filters.page));
  params.set("limit", String(REPORT_PAGE_SIZE));
  return api.get(`${BASE}?${params}`, { signal });
}

export function getSubjectsOverview(filters, signal) {
  const params = toParams(filters, ["q", "teacher", "flag"]);
  params.set("page", String(filters.page));
  params.set("limit", String(SUBJECTS_PAGE_SIZE));
  return api.get(`${BASE}/subjects?${params}`, { signal });
}

export const getConsistencyReport = (signal) => api.get(`${BASE}/consistency`, { signal });

// format: "xlsx" | "pdf". Uses the same filters as the students view.
export function downloadAssignmentsExport(filters, format) {
  const params = toParams(filters, STUDENT_KEYS);
  params.set("format", format);
  return apiDownload(`${BASE}/export?${params}`);
}