// =====================================================
// backend/src/services/defenseResource.service.js
// Rooms, time slots and jury eligibility.
// The rules here protect the defense scheduling of Day 22:
//  - no two time slots overlap
//  - a slot or room used by a defense is never changed in a way that would
//    move existing defenses, and never deleted (only deactivated)
// =====================================================

import { Room, TimeSlot, Teacher, Defense } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { normalizeText } from "../utils/text.js";

const byText = (a, b) => a.localeCompare(b, "fr", { sensitivity: "base" });

// Ids of rooms / slots already used by at least one defense (any status)
async function usedIds(field) {
  return new Set((await Defense.distinct(field)).map(String));
}

// ============================ ROOMS ============================
const toRoomView = (room, used) => ({
  id: String(room._id),
  name: room.name,
  building: room.building ?? "",
  capacity: room.capacity ?? null,
  isActive: room.isActive,
  inUse: used.has(String(room._id)),
});

// "Salle A1" and "salle a1" are the same name
async function assertRoomNameFree(name, exceptId) {
  const wanted = normalizeText(name);
  const rooms = await Room.find().select("name").lean();
  const clash = rooms.find((room) => String(room._id) !== String(exceptId) && normalizeText(room.name) === wanted);
  if (clash) throw new AppError("A room with this name already exists.", 409);
}

export async function listRooms() {
  const [rooms, used] = await Promise.all([Room.find().lean(), usedIds("room")]);
  return rooms.sort((a, b) => byText(a.name, b.name)).map((room) => toRoomView(room, used));
}

export async function createRoom({ admin, data, req }) {
  await assertRoomNameFree(data.name);
  let room;
  try {
    room = await Room.create({
      name: data.name, building: data.building || undefined, capacity: data.capacity,
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError("A room with this name already exists.", 409);
    throw error;
  }
  await logAudit({
    req, actor: admin, action: "room.create", outcome: "success",
    resourceType: "room", resourceId: room._id,
  });
  return toRoomView(room, new Set());
}

export async function updateRoom({ admin, roomId, data, req }) {
  const room = await Room.findById(roomId);
  if (!room) throw new AppError("Resource not found.", 404);

  if (data.name !== undefined) {
    await assertRoomNameFree(data.name, room._id);
    room.name = data.name;
  }
  if (data.building !== undefined) room.building = data.building || undefined;
  if (data.capacity !== undefined) room.capacity = data.capacity ?? undefined; // null removes it
  if (data.isActive !== undefined) room.isActive = data.isActive;

  try {
    await room.save();
  } catch (error) {
    if (error.code === 11000) throw new AppError("A room with this name already exists.", 409);
    throw error;
  }
  await logAudit({
    req, actor: admin, action: "room.update", outcome: "success",
    resourceType: "room", resourceId: room._id, details: { fields: Object.keys(data).join(",") },
  });
  return toRoomView(room, await usedIds("room"));
}

export async function deleteRoom({ admin, roomId, req }) {
  const room = await Room.findById(roomId);
  if (!room) throw new AppError("Resource not found.", 404);

  if (await Defense.exists({ room: room._id })) {
    throw new AppError("This room is used by defenses. Deactivate it instead of deleting it.", 409);
  }
  await Room.deleteOne({ _id: room._id });
  await logAudit({
    req, actor: admin, action: "room.delete", outcome: "success",
    resourceType: "room", resourceId: room._id,
  });
}

// ========================== TIME SLOTS ==========================
const toSlotView = (slot, used) => ({
  id: String(slot._id),
  label: slot.label,
  startTime: slot.startTime,
  endTime: slot.endTime,
  isActive: slot.isActive,
  inUse: used.has(String(slot._id)),
});

// Two slots overlap when each one starts before the other ends.
// ("HH:MM" texts compare correctly in alphabetical order.)
// ALL slots count, even inactive ones: a past defense may still use them.
async function assertNoOverlap({ startTime, endTime }, exceptId) {
  const slots = await TimeSlot.find().select("startTime endTime").lean();
  const clash = slots.find(
    (slot) => String(slot._id) !== String(exceptId) && startTime < slot.endTime && slot.startTime < endTime
  );
  if (clash) throw new AppError("A time slot overlaps with this one.", 409);
}

export async function listTimeSlots() {
  const [slots, used] = await Promise.all([TimeSlot.find().lean(), usedIds("timeSlot")]);
  return slots.sort((a, b) => a.startTime.localeCompare(b.startTime)).map((slot) => toSlotView(slot, used));
}

export async function createTimeSlot({ admin, data, req }) {
  await assertNoOverlap(data);
  let slot;
  try {
    slot = await TimeSlot.create(data);
  } catch (error) {
    if (error.code === 11000) throw new AppError("A time slot overlaps with this one.", 409);
    throw error;
  }
  await logAudit({
    req, actor: admin, action: "timeslot.create", outcome: "success",
    resourceType: "timeslot", resourceId: slot._id,
  });
  return toSlotView(slot, new Set());
}

export async function updateTimeSlot({ admin, slotId, data, req }) {
  const slot = await TimeSlot.findById(slotId);
  if (!slot) throw new AppError("Resource not found.", 404);

  const startTime = data.startTime ?? slot.startTime;
  const endTime = data.endTime ?? slot.endTime;
  const hoursChanged = startTime !== slot.startTime || endTime !== slot.endTime;

  if (hoursChanged) {
    if (endTime <= startTime) throw new AppError("The end time must be after the start time.", 400);
    // Changing the hours would silently move the defenses already scheduled in this slot
    if (await Defense.exists({ timeSlot: slot._id })) {
      throw new AppError(
        "This time slot is used by defenses: its hours cannot be changed. Create a new slot instead.", 409
      );
    }
    await assertNoOverlap({ startTime, endTime }, slot._id);
  }

  if (data.label !== undefined) slot.label = data.label;
  if (data.isActive !== undefined) slot.isActive = data.isActive;
  slot.startTime = startTime;
  slot.endTime = endTime;

  try {
    await slot.save();
  } catch (error) {
    if (error.code === 11000) throw new AppError("A time slot overlaps with this one.", 409);
    throw error;
  }
  await logAudit({
    req, actor: admin, action: "timeslot.update", outcome: "success",
    resourceType: "timeslot", resourceId: slot._id, details: { fields: Object.keys(data).join(",") },
  });
  return toSlotView(slot, await usedIds("timeSlot"));
}

export async function deleteTimeSlot({ admin, slotId, req }) {
  const slot = await TimeSlot.findById(slotId);
  if (!slot) throw new AppError("Resource not found.", 404);

  if (await Defense.exists({ timeSlot: slot._id })) {
    throw new AppError("This time slot is used by defenses. Deactivate it instead of deleting it.", 409);
  }
  await TimeSlot.deleteOne({ _id: slot._id });
  await logAudit({
    req, actor: admin, action: "timeslot.delete", outcome: "success",
    resourceType: "timeslot", resourceId: slot._id,
  });
}

// ====================== JURY ELIGIBILITY ======================
const toJuryTeacherView = (teacher) => ({
  id: String(teacher._id),
  name: `${teacher.lastName} ${teacher.firstName}`,
  teacherNumber: teacher.teacherNumber,
  department: teacher.department,
  grade: teacher.grade ?? "",
  canBeJuryMember: teacher.canBeJuryMember,
  canBeJuryPresident: teacher.canBeJuryPresident,
});

export async function listJuryTeachers() {
  const teachers = await Teacher.find().lean();
  return teachers.sort((a, b) => byText(`${a.lastName} ${a.firstName}`, `${b.lastName} ${b.firstName}`))
    .map(toJuryTeacherView);
}

// Only the two jury flags can change. The rest of the teacher record belongs to the institution.
export async function updateJuryEligibility({ admin, teacherId, data, req }) {
  const teacher = await Teacher.findById(teacherId);
  if (!teacher) throw new AppError("Resource not found.", 404);

  const member = data.canBeJuryMember ?? teacher.canBeJuryMember;
  let president = data.canBeJuryPresident ?? teacher.canBeJuryPresident;

  if (data.canBeJuryPresident === true && !member) {
    throw new AppError("A president must be eligible as a jury member.", 400);
  }
  if (!member) president = false; // no longer a member: no longer a president

  teacher.canBeJuryMember = member;
  teacher.canBeJuryPresident = president;
  await teacher.save();

  await logAudit({
    req, actor: admin, action: "jury.update", outcome: "success",
    resourceType: "teacher", resourceId: teacher._id, details: { member, president },
  });
  return toJuryTeacherView(teacher);
}

// ================= What the scheduling page needs (Day 23) =================
// Only what can be CHOSEN: active rooms, active slots, eligible teachers.
export async function getDefenseResources() {
  const [rooms, slots, teachers] = await Promise.all([
    Room.find({ isActive: true }).lean(),
    TimeSlot.find({ isActive: true }).lean(),
    Teacher.find({ canBeJuryMember: true }).lean(),
  ]);
  return {
    rooms: rooms.sort((a, b) => byText(a.name, b.name)).map((room) => ({
      id: String(room._id), name: room.name, building: room.building ?? "", capacity: room.capacity ?? null,
    })),
    timeSlots: slots.sort((a, b) => a.startTime.localeCompare(b.startTime)).map((slot) => ({
      id: String(slot._id), label: slot.label, startTime: slot.startTime, endTime: slot.endTime,
    })),
    juryTeachers: teachers
      .sort((a, b) => byText(`${a.lastName} ${a.firstName}`, `${b.lastName} ${b.firstName}`))
      .map((teacher) => ({
        id: String(teacher._id),
        name: `${teacher.firstName} ${teacher.lastName}`,
        canBePresident: teacher.canBeJuryPresident,
      })),
  };
}