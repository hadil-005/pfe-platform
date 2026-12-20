// =====================================================
// backend/src/validators/audit.validators.js
// Filters of the audit log page. Unknown fields are refused.
// The "action" is compared as an exact text: it is never used as a pattern.
// =====================================================

import { z } from "zod";
import { paginationShape } from "./common.js";

function isRealDay(text) {
  const [year, month, dayOfMonth] = text.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, dayOfMonth));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === dayOfMonth;
}
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date.").refine(isRealDay, "Invalid date.");

export const auditQuerySchema = z
  .strictObject({
    q: z.string().trim().max(100, "Search text too long.").optional(),
    action: z.string().max(60).regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/, "Invalid action.").optional(),
    outcome: z.enum(["success", "failure"]).optional(),
    from: day.optional(),
    to: day.optional(),
    ...paginationShape,
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: "The start date must not be after the end date.",
    path: ["from"],
  });