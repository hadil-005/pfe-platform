// =====================================================
// backend/src/utils/ownership.js
// Ownership checks (protection against IDOR: a user guessing
// the id of someone else's resource).
// On failure we answer 404, not 403: we do not even reveal
// that the resource exists.
// Usage:  assertTeacherOwns(req.user, subject.teacher);
// =====================================================

import { ROLES } from "../config/constants.js";
import { AppError } from "./AppError.js";

// Works with an ObjectId, a string or a populated document
const idOf = (value) => String(value?._id ?? value);

export function isTeacherOwner(user, teacherId) {
  return user?.role === ROLES.TEACHER && Boolean(user.teacher) && idOf(user.teacher) === idOf(teacherId);
}

export function isStudentOwner(user, studentId) {
  return user?.role === ROLES.STUDENT && Boolean(user.student) && idOf(user.student) === idOf(studentId);
}

export function assertTeacherOwns(user, teacherId) {
  if (!isTeacherOwner(user, teacherId)) throw new AppError("Resource not found.", 404);
}

export function assertStudentOwns(user, studentId) {
  if (!isStudentOwner(user, studentId)) throw new AppError("Resource not found.", 404);
}