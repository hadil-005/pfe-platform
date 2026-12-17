// =====================================================
// backend/src/routes/adminResources.routes.js
// Mounted on /api/admin. Administrator only.
// GET/POST        /rooms        GET/PATCH/DELETE ... /rooms/:id
// GET/POST        /time-slots   PATCH/DELETE      /time-slots/:id
// GET             /jury-teachers    PATCH         /jury-teachers/:id
// GET             /defense-resources  (what the scheduling form may choose)
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import {
  createRoomSchema, updateRoomSchema, createTimeSlotSchema, updateTimeSlotSchema, updateJurySchema,
} from "../validators/defenseResource.validators.js";
import {
  listRooms, createRoom, updateRoom, deleteRoom,
  listTimeSlots, createTimeSlot, updateTimeSlot, deleteTimeSlot,
  listJuryTeachers, updateJuryEligibility, getDefenseResources,
} from "../services/defenseResource.service.js";

const router = Router();
const manage = protect("resource:manage");

// ----- Rooms -----
router.get("/rooms", ...manage, async (req, res) => {
  res.json({ status: "ok", items: await listRooms() });
});
router.post("/rooms", ...manage, validate(createRoomSchema), async (req, res) => {
  res.status(201).json({ status: "ok", room: await createRoom({ admin: req.user, data: req.valid.body, req }) });
});
router.patch(
  "/rooms/:id", ...manage, validate(idParamSchema, "params"), validate(updateRoomSchema),
  async (req, res) => {
    res.json({
      status: "ok",
      room: await updateRoom({ admin: req.user, roomId: req.valid.params.id, data: req.valid.body, req }),
    });
  }
);
router.delete("/rooms/:id", ...manage, validate(idParamSchema, "params"), async (req, res) => {
  await deleteRoom({ admin: req.user, roomId: req.valid.params.id, req });
  res.json({ status: "ok" });
});

// ----- Time slots -----
router.get("/time-slots", ...manage, async (req, res) => {
  res.json({ status: "ok", items: await listTimeSlots() });
});
router.post("/time-slots", ...manage, validate(createTimeSlotSchema), async (req, res) => {
  res.status(201).json({
    status: "ok", timeSlot: await createTimeSlot({ admin: req.user, data: req.valid.body, req }),
  });
});
router.patch(
  "/time-slots/:id", ...manage, validate(idParamSchema, "params"), validate(updateTimeSlotSchema),
  async (req, res) => {
    res.json({
      status: "ok",
      timeSlot: await updateTimeSlot({ admin: req.user, slotId: req.valid.params.id, data: req.valid.body, req }),
    });
  }
);
router.delete("/time-slots/:id", ...manage, validate(idParamSchema, "params"), async (req, res) => {
  await deleteTimeSlot({ admin: req.user, slotId: req.valid.params.id, req });
  res.json({ status: "ok" });
});

// ----- Jury eligibility -----
router.get("/jury-teachers", ...manage, async (req, res) => {
  res.json({ status: "ok", items: await listJuryTeachers() });
});
router.patch(
  "/jury-teachers/:id", ...manage, validate(idParamSchema, "params"), validate(updateJurySchema),
  async (req, res) => {
    res.json({
      status: "ok",
      teacher: await updateJuryEligibility({
        admin: req.user, teacherId: req.valid.params.id, data: req.valid.body, req,
      }),
    });
  }
);

// ----- For the scheduling form -----
router.get("/defense-resources", ...protect("defense:schedule"), async (req, res) => {
  res.json({ status: "ok", ...(await getDefenseResources()) });
});

export default router;