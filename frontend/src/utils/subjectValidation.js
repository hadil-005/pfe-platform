// =====================================================
// frontend/src/utils/subjectValidation.js
// Checks the subject form before sending it (better experience).
// The backend validates again: these checks are not security.
// =====================================================

import { SUBJECT_LIMITS as LIMITS } from "../config/subjects.js";

export const EMPTY_SUBJECT = Object.freeze({
  title: "",
  domain: "",
  description: "",
  problem: "",
  objectives: "",
  technologies: [],
  prerequisites: "",
  constraints: "",
  maxStudents: "1", // a <select> always gives text
});

// Subject received from the API -> values of the form
export function toFormValues(subject) {
  return {
    title: subject.title,
    domain: subject.domain ?? "",
    description: subject.description,
    problem: subject.problem,
    objectives: subject.objectives,
    technologies: [...subject.technologies],
    prerequisites: subject.prerequisites ?? "",
    constraints: subject.constraints ?? "",
    maxStudents: String(subject.maxStudents),
  };
}

function checkRequired(errors, field, label, value, { min, max }) {
  const length = value.trim().length;
  if (length < min) errors[field] = `${label} : au moins ${min} caractères.`;
  else if (length > max) errors[field] = `${label} : ${max} caractères maximum.`;
}

export function validateSubject(values) {
  const errors = {};
  checkRequired(errors, "title", "Le titre", values.title, LIMITS.title);
  if (!values.domain) errors.domain = "Choisissez le domaine du sujet.";
  checkRequired(errors, "description", "La description", values.description, LIMITS.description);
  checkRequired(errors, "problem", "La problématique", values.problem, LIMITS.problem);
  checkRequired(errors, "objectives", "Les objectifs", values.objectives, LIMITS.objectives);

  if (values.technologies.length === 0) {
    errors.technologies = "Ajoutez au moins une technologie ou un outil (sinon le sujet ne pourra pas être soumis).";
  }
  if (values.prerequisites.trim().length > LIMITS.optionalText.max) {
    errors.prerequisites = `${LIMITS.optionalText.max} caractères maximum.`;
  }
  if (values.constraints.trim().length > LIMITS.optionalText.max) {
    errors.constraints = `${LIMITS.optionalText.max} caractères maximum.`;
  }

  const students = Number(values.maxStudents);
  if (!Number.isInteger(students) || students < LIMITS.maxStudents.min || students > LIMITS.maxStudents.max) {
    errors.maxStudents = `Choisissez un nombre entre ${LIMITS.maxStudents.min} et ${LIMITS.maxStudents.max}.`;
  }
  return errors;
}

// Values of the form -> data sent to the API
export function toPayload(values) {
  return {
    title: values.title.trim(),
    domain: values.domain,
    description: values.description.trim(),
    problem: values.problem.trim(),
    objectives: values.objectives.trim(),
    technologies: values.technologies,
    prerequisites: values.prerequisites.trim(),
    constraints: values.constraints.trim(),
    maxStudents: Number(values.maxStudents),
  };
}