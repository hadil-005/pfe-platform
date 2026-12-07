// =====================================================
// backend/src/routes/studentDossier.routes.js
// The student's own dossier.
// GET  /api/student/dossier         my project + the state of my 3 documents
// POST /api/student/dossier/:type   deposit or replace (multipart, field "file")
//      type = final_thesis | plagiarism_report
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { uploadLimiter } from "../middleware/security.js";
import { receiveFile } from "../middleware/upload.js";
import { studentUploadGate } from "../middleware/documentGate.js";
import { studentUploadParamsSchema } from "../validators/document.validators.js";
import { buildDossier, getActiveAssignmentOfStudent } from "../services/dossier.service.js";
import { storeDocumentVersion } from "../services/documentUpload.service.js";

const router = Router();

router.get("/", ...protect("dossier:read-own"), async (req, res) => {
  const assignment = await getActiveAssignmentOfStudent(req.user);
  if (!assignment) return res.json({ status: "ok", assignment: null, dossier: null });

  await assignment.populate([
    { path: "subject", select: "title" },
    { path: "teacher", select: "firstName lastName" },
  ]);
  res.json({
    status: "ok",
    assignment: {
      subjectTitle: assignment.subject?.title ?? null,
      supervisorName: assignment.teacher
        ? `${assignment.teacher.firstName} ${assignment.teacher.lastName}`
        : null,
    },
    dossier: await buildDossier(assignment, { viewer: "student" }),
  });
});

router.post(
  "/:type",
  ...protect("document:upload-student"),
  uploadLimiter,
  validate(studentUploadParamsSchema, "params"),
  studentUploadGate,
  receiveFile(),
  async (req, res) => {
    await storeDocumentVersion({ context: req.docContext, file: req.file, user: req.user, req });
    res.status(201).json({
      status: "ok",
      dossier: await buildDossier(req.docContext.assignment, { viewer: "student" }),
    });
  }
);

export default router;