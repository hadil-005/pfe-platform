// =====================================================
// frontend/src/api/teacherApplications.js
// Calls made by a TEACHER: applications received, decisions, students.
// =====================================================

import { api } from "./client.js";

const encode = (id) => encodeURIComponent(id);

// status / subject are optional ("" or null = no filter)
export function listTeacherApplications({ status, subject, page, limit }, signal) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (subject) params.set("subject", subject);
  params.set("page", String(page));
  params.set("limit", String(limit));
  return api.get(`/teacher/applications?${params}`, { signal });
}

// Light version for the dashboard: only the counters
export const getApplicationsOverview = (signal) =>
  listTeacherApplications({ status: "pending", page: 1, limit: 1 }, signal);

export const acceptApplication = (id, comment) =>
  api.post(`/teacher/applications/${encode(id)}/accept`, comment ? { comment } : {});

export const refuseApplication = (id, comment) =>
  api.post(`/teacher/applications/${encode(id)}/refuse`, comment ? { comment } : {});

export const listSupervisedStudents = (signal) => api.get("/teacher/assignments", { signal });