// =====================================================
// backend/src/validators/common.js
// Reusable building blocks for all validators.
// =====================================================

import { z } from "zod";

// A MongoDB identifier: exactly 24 hexadecimal characters
export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid identifier.");

// URL like /something/:id
export const idParamSchema = z.strictObject({ id: objectIdSchema });

// Pagination for lists: ?page=1&limit=20 (limit capped at 100)
export const paginationShape = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};