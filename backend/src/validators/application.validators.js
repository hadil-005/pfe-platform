// =====================================================
// backend/src/validators/application.validators.js
// What a student may send when applying. There is NO student field
// (the identity comes from the session) and NO status field.
// =====================================================

import { z } from "zod";
import { objectIdSchema } from "./common.js";

// ---------- CONFIGURATION ----------
const MAX_MOTIVATION_LENGTH = 1500;
// -----------------------------------

export const createApplicationSchema = z.strictObject({
  subjectId: objectIdSchema,
  motivation: z.string().trim().max(MAX_MOTIVATION_LENGTH, "Motivation too long.").optional(),
});