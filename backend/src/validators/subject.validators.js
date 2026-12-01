// =====================================================
// backend/src/validators/subject.validators.js
// Exact shape of the data a teacher may send for a subject.
// strictObject: any other field (status, teacher, slot...) is REFUSED,
// so nobody can set what only the server decides (mass assignment).
// =====================================================

import { z } from "zod";
import { RULES, SUBJECT_DOMAINS } from "../config/constants.js";

// ---------- CONFIGURATION ----------
const LIMITS = {
  title: { min: 5, max: 200 },
  description: { min: 20, max: 5000 },
  problem: { min: 10, max: 2000 },
  objectives: { min: 10, max: 3000 },
  optionalText: 1000,
  technologyName: 60,
  technologiesCount: 20,
};
// -----------------------------------

const requiredText = (label, { min, max }) =>
  z.string().trim()
    .min(min, `${label} is too short (minimum ${min} characters).`)
    .max(max, `${label} is too long (maximum ${max} characters).`);

const optionalText = z.string().trim().max(LIMITS.optionalText, `Text is too long (maximum ${LIMITS.optionalText}).`);

const technologyList = z
  .array(z.string().trim().min(1, "Empty technology name.").max(LIMITS.technologyName, "Technology name too long."))
  .max(LIMITS.technologiesCount, `Too many technologies (maximum ${LIMITS.technologiesCount}).`);

const maxStudents = z
  .number("maxStudents must be a number.")
  .int("maxStudents must be a whole number.")
  .min(1, "maxStudents must be at least 1.")
  .max(RULES.MAX_STUDENTS_PER_SUBJECT, `maxStudents cannot exceed ${RULES.MAX_STUDENTS_PER_SUBJECT}.`);

// Creating a subject: the four main fields are required
export const createSubjectSchema = z.strictObject({
  title: requiredText("Title", LIMITS.title),
  domain: z.enum(SUBJECT_DOMAINS),
  description: requiredText("Description", LIMITS.description),
  problem: requiredText("Problem", LIMITS.problem),
  objectives: requiredText("Objectives", LIMITS.objectives),
  technologies: technologyList.default([]),
  prerequisites: optionalText.optional(),
  constraints: optionalText.optional(),
  maxStudents: maxStudents.default(1),
});

// Editing: every field optional, but at least one must be present
export const updateSubjectSchema = z
  .strictObject({
    title: requiredText("Title", LIMITS.title).optional(),
    domain: z.enum(SUBJECT_DOMAINS).optional(),
    description: requiredText("Description", LIMITS.description).optional(),
    problem: requiredText("Problem", LIMITS.problem).optional(),
    objectives: requiredText("Objectives", LIMITS.objectives).optional(),
    technologies: technologyList.optional(),
    prerequisites: optionalText.optional(),
    constraints: optionalText.optional(),
    maxStudents: maxStudents.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Nothing to update.");