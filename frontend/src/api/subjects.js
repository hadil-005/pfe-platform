// =====================================================
// frontend/src/api/subjects.js
// Calls to the "teacher subjects" routes of the backend.
// =====================================================

import { api } from "./client.js";

const BASE = "/teacher/subjects";
const path = (id) => `${BASE}/${encodeURIComponent(id)}`; // the id is encoded: never trusted

export const listSubjects = (signal) => api.get(BASE, { signal });
export const getSubject = (id, signal) => api.get(path(id), { signal });
export const createSubject = (payload) => api.post(BASE, payload);
export const updateSubject = (id, payload) => api.patch(path(id), payload);
export const deleteSubject = (id) => api.delete(path(id));
export const submitSubject = (id) => api.post(`${path(id)}/submit`);