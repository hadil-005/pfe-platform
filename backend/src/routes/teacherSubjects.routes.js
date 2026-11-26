// =====================================================
// backend/src/routes/teacherSubjects.routes.js
// A teacher's own subjects. Every route: logged in + CSRF + permission
// "subject:propose" (teachers only). Ownership is checked in the service.
// GET    /api/teacher/subjects            list + quota
// POST   /api/teacher/subjects            create (draft)
// GET    /api/teacher/subjects/:id        one subject
// PATCH  /api/teacher/subjects/:id        edit (draft / to modify)
// DELETE /api/teacher/subjects/:id        delete (draft only)
// POST   /api/teacher/subjects/:id/submit send to the administrator
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import { createSubjectSchema, updateSubjectSchema } from "../validators/subject.validators.js";
import {
  listTeacherSubjects, createSubject, getOwnSubject, updateSubject,
  deleteSubject, transitionSubject, toTeacherSubjectView,
} from "../services/subject.service.js";

const router = Router();
const guard = protect("subject:propose");

router.get("/", ...guard, async (req, res) => {
  res.json({ status: "ok", ...(await listTeacherSubjects(req.user)) });
});

router.post("/", ...guard, validate(createSubjectSchema), async (req, res) => {
  const subject = await createSubject(req.user, req.valid.body, req);
  res.status(201).json({ status: "ok", subject: toTeacherSubjectView(subject) });
});

router.get("/:id", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  const subject = await getOwnSubject(req.user, req.valid.params.id);
  res.json({ status: "ok", subject: toTeacherSubjectView(subject) });
});

router.patch(
  "/:id", ...guard, validate(idParamSchema, "params"), validate(updateSubjectSchema),
  async (req, res) => {
    const subject = await updateSubject(req.user, req.valid.params.id, req.valid.body, req);
    res.json({ status: "ok", subject: toTeacherSubjectView(subject) });
  }
);

router.delete("/:id", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  await deleteSubject(req.user, req.valid.params.id, req);
  res.json({ status: "ok" });
});

router.post("/:id/submit", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  const subject = await transitionSubject(req.user, req.valid.params.id, "submit", {}, req);
  res.json({ status: "ok", subject: toTeacherSubjectView(subject) });
});

export default router;