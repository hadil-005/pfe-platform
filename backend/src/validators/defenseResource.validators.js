// =====================================================
// backend/src/validators/defenseResource.validators.js
// What the administrator may send for rooms, time slots and jury
// eligibility. Unknown fields are refused.
// =====================================================

import { z } from "zod";
import { TIME_REGEX } from "../config/constants.js";

// ---------- CONFIGURATION ----------
const LIMITS = {
  roomName: { min: 2, max: 80 },
  building: 80,
  capacity: { min: 1, max: 1000 },
  slotLabel: { min: 1, max: 40 },
};
// -----------------------------------

const nonEmpty = (data) => Object.keys(data).length > 0;
const NOTHING = "Nothing to update.";

// ----- Rooms -----
const roomName = z.string().trim()
  .min(LIMITS.roomName.min, "Room name too short.")
  .max(LIMITS.roomName.max, "Room name too long.");
const building = z.string().trim().max(LIMITS.building, "Building name too long.");
const capacity = z.number("Capacity must be a number.").int("Capacity must be a whole number.")
  .min(LIMITS.capacity.min, "Capacity too small.")
  .max(LIMITS.capacity.max, "Capacity too large.");

export const createRoomSchema = z.strictObject({
  name: roomName,
  building: building.optional(),
  capacity: capacity.optional(),
});

// capacity: null removes the capacity
export const updateRoomSchema = z.strictObject({
  name: roomName.optional(),
  building: building.optional(),
  capacity: capacity.nullable().optional(),
  isActive: z.boolean().optional(),
}).refine(nonEmpty, NOTHING);

// ----- Time slots -----
const label = z.string().trim()
  .min(LIMITS.slotLabel.min, "Label required.")
  .max(LIMITS.slotLabel.max, "Label too long.");
const time = z.string().regex(TIME_REGEX, "Invalid time (use HH:MM).");

export const createTimeSlotSchema = z.strictObject({
  label,
  startTime: time,
  endTime: time,
}).refine((data) => data.endTime > data.startTime, "The end time must be after the start time.");

// The service checks the end/start rule again with the values that are not sent
export const updateTimeSlotSchema = z.strictObject({
  label: label.optional(),
  startTime: time.optional(),
  endTime: time.optional(),
  isActive: z.boolean().optional(),
}).refine(nonEmpty, NOTHING);

// ----- Jury eligibility (the ONLY fields of a teacher record an admin may change) -----
export const updateJurySchema = z.strictObject({
  canBeJuryMember: z.boolean().optional(),
  canBeJuryPresident: z.boolean().optional(),
}).refine(nonEmpty, NOTHING);