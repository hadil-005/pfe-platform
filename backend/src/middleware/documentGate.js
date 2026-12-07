// =====================================================
// backend/src/middleware/documentGate.js
// "Gates" placed BEFORE the file is received. They find the assignment,
// check that this user may deposit this document right now, and leave the
// result in req.docContext.
//
// ORDER IN A ROUTE:
//   protect(...) -> uploadLimiter -> validate(params) -> gate -> receiveFile() -> handler
// =====================================================

import { RULES, ASSIGNMENT_STATUS, DOCUMENT_TYPE } from "../config/constants.js";
import { Assignment } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { assertTeacherOwns } from "../utils/ownership.js";
import { getActiveAssignmentOfStudent } from "../services/dossier.service.js";
import { buildUploadContext } from "../services/documentUpload.service.js";

// The student deposits in HIS OWN dossier: the assignment comes from the session,
// never from the request.
export async function studentUploadGate(req, res, next) {
  const assignment = await getActiveAssignmentOfStudent(req.user);
  if (!assignment) throw new AppError("You do not have a definitive assignment yet.", 409);

  req.docContext = await buildUploadContext({
    user: req.user, assignment, type: req.valid.params.type, req,
  });
  next();
}

// The teacher deposits the authorization for a student HE supervises:
// somebody else's assignment answers 404.
export async function teacherUploadGate(req, res, next) {
  const assignment = await Assignment.findOne({
    _id: req.valid.params.assignmentId,
    academicYear: RULES.CURRENT_ACADEMIC_YEAR,
    status: ASSIGNMENT_STATUS.ACTIVE,
  });
  if (!assignment) throw new AppError("Resource not found.", 404);
  assertTeacherOwns(req.user, assignment.teacher);

  req.docContext = await buildUploadContext({
    user: req.user, assignment, type: DOCUMENT_TYPE.DEFENSE_AUTHORIZATION, req,
  });
  next();
}
