// =====================================================
// backend/src/validators/adminDossier.validators.js
// =====================================================

import { z } from "zod";
import { REQUIRED_DOCUMENT_TYPES } from "../config/documents.js";
import { objectIdSchema, paginationShape } from "./common.js";

// GET /api/admin/dossiers?status=incomplete&missing=final_thesis&teacher=<id>&q=...
export const adminDossiersQuerySchema = z.strictObject({
  q: z.string().trim().max(100, "Search text too long.").optional(),
  teacher: objectIdSchema.optional(),
  status: z.enum(["complete", "incomplete"]).optional(),
  missing: z.enum(REQUIRED_DOCUMENT_TYPES).optional(),
  ...paginationShape,
});

// POST /api/admin/dossiers/:assignmentId/remind
export const dossierParamsSchema = z.strictObject({ assignmentId: objectIdSchema });