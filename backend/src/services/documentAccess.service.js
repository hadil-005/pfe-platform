// =====================================================
// backend/src/services/documentAccess.service.js
// Who may READ a document. The answer depends on the document type
// (config/documents.js) and on the relation between the user and the
// dossier: owner student, supervisor, member of the jury, administrator.
// =====================================================

import { ROLES } from "../config/constants.js";
import { DOCUMENT_INFO } from "../config/documents.js";
import { Defense } from "../models/index.js";
import { isStudentOwner, isTeacherOwner } from "../utils/ownership.js";

const teacherIdOf = (user) => user.teacher?._id ?? user.teacher;

// Is this teacher in the jury of the (active) defense of this assignment?
export async function isJuryMember(user, assignmentId) {
  const teacherId = teacherIdOf(user);
  if (user.role !== ROLES.TEACHER || !teacherId) return false;
  return Boolean(await Defense.exists({
    assignment: assignmentId, active: true, "jury.teacher": teacherId,
  }));
}

export async function canReadDocument(user, document) {
  const info = DOCUMENT_INFO[document.type];
  if (!info) return false;

  if (user.role === ROLES.ADMIN) return info.readers.includes("admin");

  if (user.role === ROLES.STUDENT) {
    return info.readers.includes("student") && isStudentOwner(user, document.student);
  }

  if (user.role === ROLES.TEACHER) {
    if (info.readers.includes("supervisor") && isTeacherOwner(user, document.supervisor)) return true;
    if (info.readers.includes("jury")) return isJuryMember(user, document.assignment);
  }
  return false;
}