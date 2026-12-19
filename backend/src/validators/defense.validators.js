// =====================================================
// backend/src/validators/defense.validators.js
// What the administrator may send to schedule, modify, cancel and list
// defenses. Unknown fields are refused. Dates are "YYYY-MM-DD" texts.
// =====================================================

import { z } from "zod";
import { DEFENSE_STATUS, RULES } from "../config/constants.js";
import { objectIdSchema, paginationShape } from "./common.js";

// ---------- CONFIGURATION ----------
const MAX_NOTES_LENGTH = 1000;
const MAX_COMMENT_LENGTH = 1000;
// -----------------------------------

// "2027-02-30" is not a real day
function isRealDay(text) {
  const [year, month, dayOfMonth] = text.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, dayOfMonth));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === dayOfMonth
  );
}
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date.").refine(isRealDay, "Invalid date.");

const notes = z.string().trim().max(MAX_NOTES_LENGTH, "Notes too long.");
const jury = z
  .array(objectIdSchema)
  .length(RULES.JURY_SIZE, `The jury must have ${RULES.JURY_SIZE} members.`)
  .refine((ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length, "Jury members must be different.");

export const scheduleDefenseSchema = z
  .strictObject({
    assignmentId: objectIdSchema,
    date: day,
    timeSlotId: objectIdSchema,
    roomId: objectIdSchema,
    jury,
    presidentId: objectIdSchema,
    adminNotes: notes.optional(),
  })
  .refine(
    (data) => data.jury.some((id) => id.toLowerCase() === data.presidentId.toLowerCase()),
    { message: "The president must be one of the jury members.", path: ["presidentId"] }
  );

// The student and the subject (the assignment) never change: cancel and schedule again instead.
export const updateDefenseSchema = z
  .strictObject({
    date: day.optional(),
    timeSlotId: objectIdSchema.optional(),
    roomId: objectIdSchema.optional(),
    jury: jury.optional(),
    presidentId: objectIdSchema.optional(),
    adminNotes: notes.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Nothing to update.");

export const cancelDefenseSchema = z.preprocess(
  (value) => value ?? {},
  z.strictObject({ comment: z.string().trim().max(MAX_COMMENT_LENGTH, "Comment too long.").optional() })
);

export const listDefensesQuerySchema = z
  .strictObject({
    status: z.enum(Object.values(DEFENSE_STATUS)).optional(),
    from: day.optional(),
    to: day.optional(),
    room: objectIdSchema.optional(),
    teacher: objectIdSchema.optional(),
    q: z.string().trim().max(100, "Search text too long.").optional(),
    ...paginationShape,
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: "The start date must not be after the end date.",
    path: ["from"],
  });

// ?date=2027-06-15&exclude=<defense id>  (exclude: ignore this defense, when editing it)
export const availabilityQuerySchema = z.strictObject({
  date: day,
  exclude: objectIdSchema.optional(),
});
// GET /api/admin/archive?q=...&page=1&limit=15
export const archiveQuerySchema = z.strictObject({
  q: z.string().trim().max(100, "Search text too long.").optional(),
  ...paginationShape,
});