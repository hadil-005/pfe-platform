// =====================================================
// backend/src/routes/adminSubjects.routes.js
// GET  /api/admin/subjects                  list (+ counts per status)
// GET  /api/admin/subjects/:id              one subject
// POST /api/admin/subjects/:id/:action      decision
//      action = start-review | request-changes | validate | refuse | close
//      body   = { "comment": "..." } (required for request-changes and refuse)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import {
  ACTION_BY_PATH, listAdminSubjectsQuerySchema, actionParamsSchema, decisionBodySchema,
} from "../validators/adminSubject.validators.js";
import {
  listSubjectsForAdmin, getSubjectForAdmin, toAdminSubjectView,
} from "../services/adminSubject.service.js";
import { transitionSubject } from "../services/subject.service.js";

const router = Router();

router.get(
  "/", ...protect("subject:list-all"), validate(listAdminSubjectsQuerySchema, "query"),
  async (req, res) => {
    res.json({ status: "ok", ...(await listSubjectsForAdmin(req.valid.query)) });
  }
);

router.get(
  "/:id", ...protect("subject:list-all"), validate(idParamSchema, "params"),
  async (req, res) => {
    const subject = await getSubjectForAdmin(req.valid.params.id);
    res.json({ status: "ok", subject: toAdminSubjectView(subject) });
  }
);

router.post(
  "/:id/:action",
  ...protect("subject:review"),
  validate(actionParamsSchema, "params"),
  validate(decisionBodySchema),
  async (req, res) => {
    const { id, action } = req.valid.params;
    // The workflow table decides if the move is allowed (role, current status, comment...)
    await transitionSubject(req.user, id, ACTION_BY_PATH[action], { comment: req.valid.body.comment }, req);
    const subject = await getSubjectForAdmin(id);
    res.json({ status: "ok", subject: toAdminSubjectView(subject) });
  }
);

export default router;