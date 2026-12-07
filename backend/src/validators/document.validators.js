// =====================================================
// backend/src/validators/document.validators.js
// What the document routes accept. Text fields sent next to an uploaded file
// are never read: only the file counts.
// =====================================================

import { z } from "zod";
import { DOCUMENT_TYPE } from "../config/constants.js";
import { objectIdSchema } from "./common.js";

// ---------- CONFIGURATION ----------
const MAX_VERSION_NUMBER = 100;
const MAX_COMMENT_LENGTH = 1000;
const MIN_DELETE_COMMENT_LENGTH = 10;
// -----------------------------------

// POST /api/student/dossier/:type  (the student only deposits these two)
export const studentUploadParamsSchema = z.strictObject({
  type: z.enum([DOCUMENT_TYPE.FINAL_THESIS, DOCUMENT_TYPE.PLAGIARISM_REPORT]),
});

// POST /api/teacher/dossiers/:assignmentId/authorization
export const teacherUploadParamsSchema = z.strictObject({ assignmentId: objectIdSchema });

// GET /api/documents/:id/download?version=2
export const downloadQuerySchema = z.strictObject({
  version: z.coerce.number().int().min(1).max(MAX_VERSION_NUMBER).optional(),
});

// DELETE /api/admin/documents/:id   { "comment": "reason" }  (the reason is required)
export const deleteDocumentBodySchema = z.strictObject({
  comment: z
    .string()
    .trim()
    .min(MIN_DELETE_COMMENT_LENGTH, "Comment too short.")
    .max(MAX_COMMENT_LENGTH, "Comment too long."),
});