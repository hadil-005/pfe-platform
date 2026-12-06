// =====================================================
// backend/src/validators/adminAssignment.validators.js
// Filters accepted by the administrator's assignment routes.
// Unknown parameters are refused.
// =====================================================

import { z } from "zod";
import { objectIdSchema, paginationShape } from "./common.js";

// ---------- CONFIGURATION ----------
const MAX = { search: 100, formation: 120, specialty: 120, group: 30 };
const REPORT_STATUSES = ["assigned", "pending", "unassigned"];
const SUBJECT_FLAGS = ["no_applications", "no_assignment", "full"];
const EXPORT_FORMATS = ["pdf", "xlsx"];
// -----------------------------------

const text = (max) => z.string().trim().min(1).max(max);

// The filters shared by the list and the export
const reportFilters = {
  q: z.string().trim().max(MAX.search, "Search text too long.").optional(),
  formation: text(MAX.formation).optional(),
  specialty: text(MAX.specialty).optional(),
  group: text(MAX.group).optional(),
  teacher: objectIdSchema.optional(),
  status: z.enum(REPORT_STATUSES).optional(),
};

export const reportQuerySchema = z.strictObject({ ...reportFilters, ...paginationShape });

export const exportQuerySchema = z.strictObject({
  format: z.enum(EXPORT_FORMATS),
  ...reportFilters,
});

export const subjectsOverviewQuerySchema = z.strictObject({
  q: z.string().trim().max(MAX.search, "Search text too long.").optional(),
  teacher: objectIdSchema.optional(),
  flag: z.enum(SUBJECT_FLAGS).optional(),
  ...paginationShape,
});
