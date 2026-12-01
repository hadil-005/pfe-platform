// =====================================================
// backend/src/validators/catalogue.validators.js
// Filters accepted by the student catalogue. Unknown parameters are
// refused. The frontend simply leaves out the filters that are empty.
// =====================================================

import { z } from "zod";
import { SUBJECT_DOMAINS } from "../config/constants.js";
import { objectIdSchema, paginationShape } from "./common.js";

// ---------- CONFIGURATION ----------
const MAX_SEARCH_LENGTH = 100;
const MAX_TECHNOLOGY_LENGTH = 60;
const SORT_OPTIONS = ["title", "recent"]; // alphabetical | most recently published
// -----------------------------------

export const catalogueQuerySchema = z.strictObject({
  q: z.string().trim().max(MAX_SEARCH_LENGTH, "Search text too long.").optional(),
  domain: z.enum(SUBJECT_DOMAINS).optional(),
  technology: z.string().trim().min(1).max(MAX_TECHNOLOGY_LENGTH).optional(),
  teacher: objectIdSchema.optional(),
  sort: z.enum(SORT_OPTIONS).default("title"),
  ...paginationShape,
});