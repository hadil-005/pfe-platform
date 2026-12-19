// =====================================================
// backend/src/routes/adminDefenses.routes.js
// Defense scheduling (administrator only).
// GET   /api/admin/defenses                 list (filters, counts)
// GET   /api/admin/defenses/schedulable     students who can be scheduled
// GET   /api/admin/defenses/availability    what is taken on a date
// POST  /api/admin/defenses                 schedule
// PATCH /api/admin/defenses/:id             modify
// POST  /api/admin/defenses/:id/cancel      cancel
// The fixed paths are declared BEFORE "/:id".
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import {
  scheduleDefenseSchema, updateDefenseSchema, cancelDefenseSchema,
  listDefensesQuerySchema, availabilityQuerySchema,
} from "../validators/defense.validators.js";

import {
  scheduleDefense, updateDefense, cancelDefense, listDefenses,
  listSchedulableAssignments, getAvailability, getDefenseForAdmin,
  markDefenseCompleted, archiveDefense,
} from "../services/defense.service.js";

const router = Router();
const guard = protect("defense:schedule");

router.get("/", ...guard, validate(listDefensesQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await listDefenses(req.valid.query)) });
});

router.get("/schedulable", ...guard, async (req, res) => {
  res.json({ status: "ok", items: await listSchedulableAssignments() });
});

router.get("/availability", ...guard, validate(availabilityQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await getAvailability(req.valid.query)) });
});
router.get("/:id", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  res.json({ status: "ok", defense: await getDefenseForAdmin(req.valid.params.id) });
});

router.post("/", ...guard, validate(scheduleDefenseSchema), async (req, res) => {
  const defense = await scheduleDefense({ admin: req.user, data: req.valid.body, req });
  res.status(201).json({ status: "ok", defense });
});

router.patch(
  "/:id", ...guard, validate(idParamSchema, "params"), validate(updateDefenseSchema),
  async (req, res) => {
    const defense = await updateDefense({
      admin: req.user, defenseId: req.valid.params.id, data: req.valid.body, req,
    });
    res.json({ status: "ok", defense });
  }
);

router.post(
  "/:id/cancel", ...guard, validate(idParamSchema, "params"), validate(cancelDefenseSchema),
  async (req, res) => {
    const defense = await cancelDefense({
      admin: req.user, defenseId: req.valid.params.id, comment: req.valid.body.comment, req,
    });
    res.json({ status: "ok", defense });
  }
);
router.post("/:id/complete", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  const defense = await markDefenseCompleted({ admin: req.user, defenseId: req.valid.params.id, req });
  res.json({ status: "ok", defense });
});

router.post("/:id/archive", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  const defense = await archiveDefense({ admin: req.user, defenseId: req.valid.params.id, req });
  res.json({ status: "ok", defense });
});

export default router;