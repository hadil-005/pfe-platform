// =====================================================
// frontend/src/api/applications.js
// Calls made by a STUDENT: applications and project.
// =====================================================

import { api } from "./client.js";

const encode = (id) => encodeURIComponent(id); // identifiers are never trusted

export const listMyApplications = (signal) => api.get("/student/applications", { signal });

export const applyToSubject = (subjectId, motivation) =>
  api.post("/student/applications", { subjectId, ...(motivation ? { motivation } : {}) });

export const withdrawApplication = (id) =>
  api.post(`/student/applications/${encode(id)}/withdraw`, {});

export const getMyAssignment = (signal) => api.get("/student/assignment", { signal });