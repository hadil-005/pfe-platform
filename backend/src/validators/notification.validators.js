// =====================================================
// backend/src/validators/notification.validators.js
// =====================================================

import { z } from "zod";
import { paginationShape } from "./common.js";

// ?unread=true&page=1&limit=20
export const notificationsQuerySchema = z.strictObject({
  unread: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  ...paginationShape,
});