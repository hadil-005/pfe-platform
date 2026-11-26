// =====================================================
// backend/src/validators/adminSubject.validators.js
// Shape of the data accepted by the administrator's subject routes.
// =====================================================

import { z } from "zod";
import { objectIdSchema, paginationShape } from "./common.js";
import { ADMIN_VISIBLE_STATUSES } from "../config/subjectWorkflow.js";

// Word used in the address -> action of the workflow table (subjectWorkflow.js)
export const ACTION_BY_PATH = Object.freeze({
  "start-review": "start_review",
  "request-changes": "request_changes",
  validate: "validate",
  refuse: "refuse",
  close: "close",
});

const MAX_COMMENT_LENGTH = 1000;

// ?status=submitted  or  ?status=submitted,under_review  (draft is refused)
export const listAdminSubjectsQuerySchema = z.strictObject({
  status: z
    .string()
    .max(120)
    .transform((value) => [...new Set(value.split(","))])
    .pipe(z.array(z.enum(ADMIN_VISIBLE_STATUSES)).min(1))
    .optional(),
  ...paginationShape,
});

// /api/admin/subjects/:id/:action
export const actionParamsSchema = z.strictObject({
  id: objectIdSchema,
  action: z.enum(Object.keys(ACTION_BY_PATH)),
});

// An empty body is accepted (validate, start-review...). Any extra field is refused.
export const decisionBodySchema = z.preprocess(
  (value) => value ?? {},
  z.strictObject({
    comment: z.string().trim().max(MAX_COMMENT_LENGTH, "Comment too long.").optional(),
  })
);