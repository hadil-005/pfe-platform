// =====================================================
// backend/src/validators/teacherApplication.validators.js
// What a teacher may send when reviewing applications.
// A decision carries only an optional comment: the student, the
// subject and the status are never taken from the request.
// =====================================================

import { z } from "zod";
import { APPLICATION_STATUS } from "../config/constants.js";
import { objectIdSchema, paginationShape } from "./common.js";

// ---------- CONFIGURATION ----------
const MAX_COMMENT_LENGTH = 1000;
// -----------------------------------

// ?subject=<id>&status=pending&page=1&limit=20
export const teacherApplicationsQuerySchema = z.strictObject({
  subject: objectIdSchema.optional(),
  status: z.enum(Object.values(APPLICATION_STATUS)).optional(),
  ...paginationShape,
});

// ?subject=<id>
export const assignmentsQuerySchema = z.strictObject({
  subject: objectIdSchema.optional(),
});

// Accept / refuse: an empty body is fine; any extra field is refused
export const decisionBodySchema = z.preprocess(
  (value) => value ?? {},
  z.strictObject({
    comment: z.string().trim().max(MAX_COMMENT_LENGTH, "Comment too long.").optional(),
  })
);