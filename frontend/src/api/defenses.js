// =====================================================
// frontend/src/api/defenses.js
// Calls to the defense routes (administrator, student, teacher).
// =====================================================

import { api, apiUpload } from "./client.js";
import { ARCHIVE_PAGE_SIZE, DEFENSE_PAGE_SIZE } from "../config/defenses.js";

const encode = (value) => encodeURIComponent(value);

// ----- Administrator -----
export function listAdminDefenses(filters, signal) {
  const params = new URLSearchParams();
  for (const key of ["status", "q", "room", "teacher", "from", "to"]) {
    if (filters[key]) params.set(key, filters[key]);
  }
  params.set("page", String(filters.page));
  params.set("limit", String(DEFENSE_PAGE_SIZE));
  return api.get(`/admin/defenses?${params}`, { signal });
}

export const getAdminDefense = (id, signal) => api.get(`/admin/defenses/${encode(id)}`, { signal });
export const listSchedulable = (signal) => api.get("/admin/defenses/schedulable", { signal });
export const getDefenseResources = (signal) => api.get("/admin/defense-resources", { signal });

export function getDefenseAvailability({ date, exclude }, signal) {
  const params = new URLSearchParams({ date });
  if (exclude) params.set("exclude", exclude);
  return api.get(`/admin/defenses/availability?${params}`, { signal });
}

export const scheduleDefense = (payload) => api.post("/admin/defenses", payload);
export const updateDefense = (id, payload) => api.patch(`/admin/defenses/${encode(id)}`, payload);
export const cancelDefense = (id, comment) =>
  api.post(`/admin/defenses/${encode(id)}/cancel`, comment ? { comment } : {});

// ----- Student and teacher -----
export const getMyDefense = (signal) => api.get("/student/defense", { signal });
export const listTeacherDefenses = (signal) => api.get("/teacher/defenses", { signal });
// ----- Life of the defense -----
export const markDefenseCompleted = (id) => api.post(`/admin/defenses/${encode(id)}/complete`, {});
export const archiveDefense = (id) => api.post(`/admin/defenses/${encode(id)}/archive`, {});
export const uploadDefenseReport = (id, file) => apiUpload(`/defenses/${encode(id)}/report`, file);

export function listArchive({ q, page }, signal) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  params.set("page", String(page));
  params.set("limit", String(ARCHIVE_PAGE_SIZE));
  return api.get(`/admin/archive?${params}`, { signal });
}