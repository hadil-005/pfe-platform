// =====================================================
// frontend/src/api/documents.js
// Calls to the dossier and document routes.
// =====================================================

import { api, apiDownload, apiUpload } from "./client.js";

const encode = (value) => encodeURIComponent(value); // identifiers are never trusted

// ----- Student -----
export const getMyDossier = (signal) => api.get("/student/dossier", { signal });

// type: "final_thesis" | "plagiarism_report"
export const uploadStudentDocument = (type, file) =>
  apiUpload(`/student/dossier/${encode(type)}`, file);

// ----- Teacher -----
export const getTeacherDossiers = (signal) => api.get("/teacher/dossiers", { signal });

export const uploadAuthorization = (assignmentId, file) =>
  apiUpload(`/teacher/dossiers/${encode(assignmentId)}/authorization`, file);

// ----- Both -----
export const downloadDocument = (documentId, versionNumber) =>
  apiDownload(`/documents/${encode(documentId)}/download?version=${encode(versionNumber)}`);