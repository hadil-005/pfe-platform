// =====================================================
// backend/src/routes/teacherDossiers.routes.js
// The dossiers of the students a teacher supervises.
// GET  /api/teacher/dossiers                              list
// POST /api/teacher/dossiers/:assignmentId/authorization  deposit or replace the
//      authorization of defense (multipart, field "file")
// =====================================================

import { Router } from "express";
import { RULES, ASSIGNMENT_STATUS } from "../config/constants.js";
import { Assignment } from "../models/index.js";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { uploadLimiter } from "../middleware/security.js";
import { receiveFile } from "../middleware/upload.js";
import { teacherUploadGate } from "../middleware/documentGate.js";
import { teacherUploadParamsSchema } from "../validators/document.validators.js";
import { buildDossier } from "../services/dossier.service.js";
import { storeDocumentVersion } from "../services/documentUpload.service.js";

const router = Router();

router.get("/", ...protect("dossier:read-supervised"), async (req, res) => {
  const assignments = await Assignment.find({
    teacher: req.user.teacher?._id ?? req.user.teacher,
    academicYear: RULES.CURRENT_ACADEMIC_YEAR,
    status: ASSIGNMENT_STATUS.ACTIVE,
  })
    .sort({ assignedAt: -1, _id: 1 })
    .populate("student", "firstName lastName studentNumber formation specialty group")
    .populate("subject", "title");

  const items = await Promise.all(
    assignments.map(async (assignment) => ({
      assignmentId: String(assignment._id),
      student: assignment.student
        ? {
            name: `${assignment.student.firstName} ${assignment.student.lastName}`,
            studentNumber: assignment.student.studentNumber,
            formation: assignment.student.formation,
            specialty: assignment.student.specialty,
            group: assignment.student.group,
          }
        : null,
      subject: assignment.subject
        ? { id: String(assignment.subject._id), title: assignment.subject.title }
        : null,
      dossier: await buildDossier(assignment, { viewer: "teacher" }),
    }))
  );
  res.json({ status: "ok", items });
});

router.post(
  "/:assignmentId/authorization",
  ...protect("document:upload-authorization"),
  uploadLimiter,
  validate(teacherUploadParamsSchema, "params"),
  teacherUploadGate,
  receiveFile(),
  async (req, res) => {
    await storeDocumentVersion({ context: req.docContext, file: req.file, user: req.user, req });
    res.status(201).json({
      status: "ok",
      dossier: await buildDossier(req.docContext.assignment, { viewer: "teacher" }),
    });
  }
);

export default router;