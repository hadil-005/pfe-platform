// =====================================================
// backend/src/validators/admin.validators.js
// =====================================================

import { z } from "zod";
import { ROLES, USER_STATUS } from "../config/constants.js";
import { paginationShape } from "./common.js";

export const listUsersQuerySchema = z.strictObject({
  q: z.string().trim().max(100, "Search text too long.").optional(),
  role: z.enum(Object.values(ROLES)).optional(),
  status: z.enum(Object.values(USER_STATUS)).optional(),
  ...paginationShape,
});

// An admin can only switch between active and disabled
export const setStatusSchema = z.strictObject({
  status: z.enum([USER_STATUS.ACTIVE, USER_STATUS.DISABLED]),
});

export const auditQuerySchema = z.strictObject({
  action: z.string().max(80).regex(/^[a-z0-9_.:-]+$/, "Invalid action.").optional(),
  outcome: z.enum(["success", "failure"]).optional(),
  ...paginationShape,
});