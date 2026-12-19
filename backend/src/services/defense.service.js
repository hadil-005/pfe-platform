// =====================================================
// backend/src/services/defense.service.js
// Scheduling, modifying and cancelling defenses, and reading them.
//
// EVERY scheduling rule lives here, on the server. The unique indexes of
// the database are the last line of defense against simultaneous requests:
//   Defense      : one defense per room/date/slot, one per student
//   TeacherBooking: one booking per teacher/date/slot (supervisor AND jury)
// =====================================================

import mongoose from "mongoose";
import { RULES, ASSIGNMENT_STATUS, DEFENSE_STATUS, JURY_ROLE, ROLES, DOCUMENT_TYPE } from "../config/constants.js";
import { DEFENSE_RULES } from "../config/defenseRules.js";
import { REQUIRED_DOCUMENT_TYPES, DOCUMENT_INFO, DOCUMENT_RULES } from "../config/documents.js";
import {
  Assignment, Defense, DocumentFile, Room, TimeSlot, Teacher, TeacherBooking,
} from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { normalizeText } from "../utils/text.js";
import { isDossierComplete } from "./dossier.service.js";
import {
  notifyDefenseChange,
  notifyDefenseReport,
  notifyDefenseArchived
} from "./notificationEvents.service.js";



// ---------- CONFIGURATION ----------
const YEAR = RULES.CURRENT_ACADEMIC_YEAR;
const DAY_MS = 24 * 3600 * 1000;
const SCHEDULED = DEFENSE_STATUS.SCHEDULED;
// What is loaded together with a defense
const POPULATE = [
  { path: "student", select: "firstName lastName studentNumber formation specialty group" },
  { path: "subject", select: "title" },
  { path: "supervisor", select: "firstName lastName" },
  { path: "timeSlot", select: "label startTime endTime" },
  { path: "room", select: "name building" },
  { path: "jury.teacher", select: "firstName lastName" },
];
// -----------------------------------

// An AppError carrying a short "reason" for the audit log
function reject(message, statusCode, reason, details) {
  const error = new AppError(message, statusCode, details);
  error.reason = reason;
  return error;
}

const lower = (id) => String(id).toLowerCase();
const dayText = (date) => date.toISOString().slice(0, 10);
const nameOf = (person) => (person ? `${person.firstName} ${person.lastName}` : null);
const byText = (a, b) => a.localeCompare(b, "fr", { sensitivity: "base" });

function todayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

// "2027-06-15" -> midnight UTC of that day (the validator already checked the text)
function parseDay(text) {
  const [year, month, dayOfMonth] = text.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, dayOfMonth));
}

// ====================== RULES ======================
function assertDateAllowed(date) {
  const today = todayUtc();
  if (!DEFENSE_RULES.ALLOW_PAST_DATES && date < today) {
    throw reject("The defense date cannot be in the past.", 400, "date_in_past");
  }
  if (date.getTime() > today.getTime() + DEFENSE_RULES.MAX_DAYS_AHEAD * DAY_MS) {
    throw reject("The defense date is too far in the future.", 400, "date_too_far");
  }
  if (DEFENSE_RULES.FORBIDDEN_WEEKDAYS.includes(date.getUTCDay())) {
    throw reject("Defenses cannot be scheduled on this day of the week.", 400, "forbidden_weekday");
  }
}

async function resolveRoomAndSlot({ roomId, slotId, requireActiveRoom = true, requireActiveSlot = true }) {
  const [room, slot] = await Promise.all([Room.findById(roomId), TimeSlot.findById(slotId)]);
  if (!room || (requireActiveRoom && !room.isActive)) {
    throw reject("This room is not available.", 409, "room_unavailable");
  }
  if (!slot || (requireActiveSlot && !slot.isActive)) {
    throw reject("This time slot is not available.", 409, "slot_unavailable");
  }
  return { room, slot };
}

// Jury composition and eligibility.
// knownMemberIds / knownPresidentId: people already in the jury of a defense being
// MODIFIED are not checked again (their eligibility may have changed since).
async function assertJury({ juryIds, presidentId, supervisorId, knownMemberIds = new Set(), knownPresidentId = "" }) {
  if (new Set(juryIds).size !== RULES.JURY_SIZE) {
    throw reject(`The jury must have ${RULES.JURY_SIZE} different teachers.`, 400, "jury_invalid");
  }
  if (!juryIds.includes(presidentId)) {
    throw reject("The president must be one of the jury members.", 400, "president_not_in_jury");
  }

  const teachers = await Teacher.find({ _id: mongoose.trusted({ $in: juryIds }) });
  if (teachers.length !== juryIds.length) {
    throw reject("A jury member was not found.", 409, "jury_member_missing");
  }
  const byId = new Map(teachers.map((teacher) => [String(teacher._id), teacher]));

  for (const id of juryIds) {
    if (!knownMemberIds.has(id) && !byId.get(id).canBeJuryMember) {
      throw reject("A selected teacher is not authorized to sit on a jury.", 409, "member_not_eligible");
    }
  }
  if (presidentId !== knownPresidentId && !byId.get(presidentId).canBeJuryPresident) {
    throw reject("The selected president is not authorized to preside a jury.", 409, "president_not_eligible");
  }

  const supervisorInJury = juryIds.includes(String(supervisorId));
  if (DEFENSE_RULES.SUPERVISOR_IN_JURY === "forbidden" && supervisorInJury) {
    throw reject("The supervisor cannot be a member of the jury of his own student.", 409, "supervisor_in_jury");
  }
  if (DEFENSE_RULES.SUPERVISOR_IN_JURY === "required" && !supervisorInJury) {
    throw reject("The supervisor must be a member of the jury.", 409, "supervisor_not_in_jury");
  }
}

// Everything that is already taken at this date and slot: the room and the
// teachers (in ANY role). excludeDefenseId: ignore the defense being modified.
async function findConflicts({ date, slotId, roomId, teacherIds, excludeDefenseId }) {
  // trusted(): our own operators must pass the anti-injection filter (Day 2)
  const notSelf = (field) =>
    excludeDefenseId ? { [field]: mongoose.trusted({ $ne: excludeDefenseId }) } : {};

  const [roomClash, bookings] = await Promise.all([
    Defense.findOne({ room: roomId, date, timeSlot: slotId, active: true, ...notSelf("_id") })
      .populate("room", "name").lean(),
    TeacherBooking.find({
      date, timeSlot: slotId, teacher: mongoose.trusted({ $in: teacherIds }), ...notSelf("defense"),
    }).populate("teacher", "firstName lastName").lean(),
  ]);

  const conflicts = [];
  if (roomClash) conflicts.push({ kind: "room", name: roomClash.room?.name ?? "" });
  for (const booking of bookings) {
    conflicts.push({ kind: "teacher", name: nameOf(booking.teacher) ?? "" });
  }
  return conflicts;
}

// One booking per teacher involved. A supervisor who is also on the jury has ONE booking.
function buildBookings({ defenseId, date, slotId, supervisorId, jury }) {
  const rows = new Map();
  rows.set(String(supervisorId), { teacher: supervisorId, role: "supervisor" });
  for (const member of jury) rows.set(String(member.teacher), { teacher: member.teacher, role: member.role });
  return [...rows.values()].map((row) => ({ ...row, defense: defenseId, date, timeSlot: slotId }));
}

const toJuryDocs = (juryIds, presidentId) =>
  juryIds.map((id) => ({ teacher: id, role: id === presidentId ? JURY_ROLE.PRESIDENT : JURY_ROLE.MEMBER }));

// ====================== VIEWS ======================
const slotView = (slot) =>
  slot ? { id: String(slot._id), label: slot.label, startTime: slot.startTime, endTime: slot.endTime } : null;
const roomView = (room) =>
  room ? { id: String(room._id), name: room.name, building: room.building ?? "" } : null;

// Where a defense stands in its life: what can be done with it TODAY
function lifecycleFlags(defense) {
  const hasTakenPlace = defense.date.getTime() <= todayUtc().getTime();
  const archived = Boolean(defense.archivedAt);
  const live = defense.active !== false;
  return {
    archived,
    canMarkCompleted: live && defense.status === SCHEDULED && hasTakenPlace,
    canDepositReport:
      live && !archived && hasTakenPlace &&
      [SCHEDULED, DEFENSE_STATUS.COMPLETED, DEFENSE_STATUS.REPORT_DEPOSITED].includes(defense.status),
    canArchive: live && !archived && defense.status === DEFENSE_STATUS.REPORT_DEPOSITED,
  };
}

const reportView = (defense) =>
  defense.reportDocument
    ? { id: String(defense.reportDocument), currentVersion: defense.reportVersion ?? 1 }
    : null;

export function toAdminDefenseView(defense) {
  return {
    id: String(defense._id),
    status: defense.status,
    date: dayText(defense.date),
    timeSlot: slotView(defense.timeSlot),
    room: roomView(defense.room),
    student: defense.student
      ? {
          name: nameOf(defense.student),
          studentNumber: defense.student.studentNumber,
          formation: defense.student.formation,
          specialty: defense.student.specialty,
          group: defense.student.group,
        }
      : null,
    subject: defense.subject?.title ?? null,
    supervisor: nameOf(defense.supervisor),
    jury: defense.jury.map((member) => ({
      teacherId: String(member.teacher?._id ?? member.teacher),
      name: nameOf(member.teacher),
      role: member.role,
    })),
    adminNotes: defense.adminNotes ?? "",
    canModify: defense.status === SCHEDULED && defense.active !== false,
    ...lifecycleFlags(defense),
    report: reportView(defense),
  };
}

// The student sees his defense, without the administrative notes and WITHOUT the report
function toStudentDefenseView(defense) {
  return {
    id: String(defense._id),
    status: defense.status,
    date: dayText(defense.date),
    timeSlot: defense.timeSlot
      ? { label: defense.timeSlot.label, startTime: defense.timeSlot.startTime, endTime: defense.timeSlot.endTime }
      : null,
    room: defense.room ? { name: defense.room.name, building: defense.room.building ?? "" } : null,
    subject: defense.subject?.title ?? null,
    supervisor: nameOf(defense.supervisor),
    jury: defense.jury.map((member) => ({ name: nameOf(member.teacher), role: member.role })),
    archived: Boolean(defense.archivedAt),
  };
}

// A teacher sees the defenses he is involved in, with his role(s).
// Only the PRESIDENT may deposit the report.
function toTeacherDefenseView(defense, teacherId) {
  const roles = [];
  if (String(defense.supervisor?._id ?? defense.supervisor) === teacherId) roles.push("supervisor");
  for (const member of defense.jury) {
    if (String(member.teacher?._id ?? member.teacher) === teacherId) roles.push(member.role);
  }
  return {
    ...toStudentDefenseView(defense),
    student: defense.student
      ? { name: nameOf(defense.student), studentNumber: defense.student.studentNumber }
      : null,
    roles,
    report: reportView(defense),
    canDepositReport: roles.includes(JURY_ROLE.PRESIDENT) && lifecycleFlags(defense).canDepositReport,
  };
}

const compareDefenses = (a, b) =>
  a.date.getTime() - b.date.getTime() ||
  (a.timeSlot?.startTime ?? "").localeCompare(b.timeSlot?.startTime ?? "");

const loadDefense = (id) => Defense.findById(id).populate(POPULATE);

// ====================== SCHEDULE ======================
export async function scheduleDefense({ admin, data, req }) {
  const audit = (outcome, details, resourceType = "assignment", resourceId = data.assignmentId) =>
    logAudit({ req, actor: admin, action: "defense.schedule", outcome, resourceType, resourceId, details });

  try {
    const assignment = await Assignment.findOne({
      _id: data.assignmentId, academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE,
    });
    if (!assignment) throw new AppError("Resource not found.", 404);

    // One defense per student
    if (await Defense.exists({ student: assignment.student, active: true })) {
      throw reject("This student already has a scheduled defense.", 409, "already_scheduled");
    }
    // The 3 mandatory documents must be there
    if (!(await isDossierComplete(assignment._id))) {
      throw reject(
        "The dossier is incomplete: the three mandatory documents must be deposited before scheduling.",
        409, "dossier_incomplete"
      );
    }

    const date = parseDay(data.date);
    assertDateAllowed(date);
    const { room, slot } = await resolveRoomAndSlot({ roomId: data.roomId, slotId: data.timeSlotId });

    const juryIds = data.jury.map(lower);
    const presidentId = lower(data.presidentId);
    await assertJury({ juryIds, presidentId, supervisorId: assignment.teacher });

    // Everything that is taken: the room and every teacher involved
    const teacherIds = [...new Set([String(assignment.teacher), ...juryIds])];
    const conflicts = await findConflicts({ date, slotId: slot._id, roomId: room._id, teacherIds });
    if (conflicts.length > 0) throw reject("Scheduling conflict.", 409, "conflict", conflicts);

    // If a simultaneous request won in the meantime, the database refuses us:
    // we then report what is in conflict.
    const raceConflict = async () => {
      const found = await findConflicts({ date, slotId: slot._id, roomId: room._id, teacherIds });
      return reject("Scheduling conflict.", 409, "conflict", found.length > 0 ? found : [{ kind: "unknown", name: "" }]);
    };

    let defense;
    try {
      defense = await Defense.create({
        assignment: assignment._id,
        student: assignment.student,
        subject: assignment.subject,
        supervisor: assignment.teacher,
        date,
        timeSlot: slot._id,
        room: room._id,
        jury: toJuryDocs(juryIds, presidentId),
        adminNotes: data.adminNotes || undefined,
        createdBy: admin._id,
      });
    } catch (error) {
      if (error.code === 11000) throw await raceConflict();
      throw error;
    }

    // One booking per teacher: the unique index decides between simultaneous requests.
    // If it refuses us, the defense we just created is removed.
    try {
      await TeacherBooking.insertMany(
        buildBookings({ defenseId: defense._id, date, slotId: slot._id, supervisorId: assignment.teacher, jury: defense.jury })
      );
    } catch (error) {
      await TeacherBooking.deleteMany({ defense: defense._id });
      await Defense.deleteOne({ _id: defense._id });
      if (error.code === 11000) throw await raceConflict();
      throw error;
    }

    await audit("success", {}, "defense", defense._id);
    await notifyDefenseChange({ defenseId: defense._id, kind: "scheduled" });
    return toAdminDefenseView(await loadDefense(defense._id));
  } catch (error) {
    if (error instanceof AppError) await audit("failure", { reason: error.reason ?? "rejected" });
    throw error;
  }
}

// ====================== MODIFY ======================
export async function updateDefense({ admin, defenseId, data, req }) {
  const audit = (outcome, details) =>
    logAudit({ req, actor: admin, action: "defense.update", outcome, resourceType: "defense", resourceId: defenseId, details });

  try {
    const defense = await Defense.findById(defenseId);
    if (!defense) throw new AppError("Resource not found.", 404);
    if (!defense.active || defense.status !== SCHEDULED) {
      throw reject("Only a scheduled defense can be modified.", 409, "not_modifiable");
    }

    // The new values: what is sent, or what the defense already has
    const currentJuryIds = defense.jury.map((member) => String(member.teacher));
    const currentPresident = String(defense.jury.find((member) => member.role === JURY_ROLE.PRESIDENT)?.teacher ?? "");
    const date = data.date ? parseDay(data.date) : defense.date;
    const slotId = data.timeSlotId ? lower(data.timeSlotId) : String(defense.timeSlot);
    const roomId = data.roomId ? lower(data.roomId) : String(defense.room);
    const juryIds = data.jury ? data.jury.map(lower) : currentJuryIds;
    const presidentId = data.presidentId ? lower(data.presidentId) : currentPresident;

    // Only what CHANGED is checked against the "available / eligible" rules
    if (data.date && dayText(date) !== dayText(defense.date)) assertDateAllowed(date);
    const { room, slot } = await resolveRoomAndSlot({
      roomId, slotId,
      requireActiveRoom: roomId !== String(defense.room),
      requireActiveSlot: slotId !== String(defense.timeSlot),
    });
    await assertJury({
      juryIds, presidentId, supervisorId: defense.supervisor,
      knownMemberIds: new Set(currentJuryIds), knownPresidentId: currentPresident,
    });

    const teacherIds = [...new Set([String(defense.supervisor), ...juryIds])];
    const conflictArgs = {
      date, slotId: slot._id, roomId: room._id, teacherIds, excludeDefenseId: defense._id,
    };
    const conflicts = await findConflicts(conflictArgs);
    if (conflicts.length > 0) throw reject("Scheduling conflict.", 409, "conflict", conflicts);
    const raceConflict = async () => {
      const found = await findConflicts(conflictArgs);
      return reject("Scheduling conflict.", 409, "conflict", found.length > 0 ? found : [{ kind: "unknown", name: "" }]);
    };

    // What we need to put everything back if the second step fails
    const oldJury = defense.jury.map((member) => ({ teacher: member.teacher, role: member.role }));
    const oldBookings = (await TeacherBooking.find({ defense: defense._id }).lean())
      .map(({ teacher, date: bookedDate, timeSlot, defense: owner, role }) => ({ teacher, date: bookedDate, timeSlot, defense: owner, role }));
    const restoreUpdate = {
      $set: { date: defense.date, timeSlot: defense.timeSlot, room: defense.room, jury: oldJury },
    };
    if (defense.adminNotes) restoreUpdate.$set.adminNotes = defense.adminNotes;
    else restoreUpdate.$unset = { adminNotes: 1 };

    // Step 1: the defense itself (its unique indexes protect room and jury)
    const newJury = toJuryDocs(juryIds, presidentId);
    const update = { $set: { date, timeSlot: slot._id, room: room._id, jury: newJury } };
    if (data.adminNotes !== undefined) {
      if (data.adminNotes) update.$set.adminNotes = data.adminNotes;
      else update.$unset = { adminNotes: 1 };
    }
    let updated;
    try {
      updated = await Defense.findOneAndUpdate(
        { _id: defense._id, status: SCHEDULED, active: true }, update, { new: true }
      );
    } catch (error) {
      if (error.code === 11000) throw await raceConflict();
      throw error;
    }
    if (!updated) throw reject("The defense was modified in the meantime. Reload and try again.", 409, "modified_in_meantime");

    // Step 2: the teachers' bookings are replaced. If the unique index refuses
    // (a simultaneous request), everything is put back as it was.
    try {
      await TeacherBooking.deleteMany({ defense: defense._id });
      await TeacherBooking.insertMany(
        buildBookings({ defenseId: defense._id, date, slotId: slot._id, supervisorId: defense.supervisor, jury: newJury })
      );
    } catch (error) {
      await Defense.updateOne({ _id: defense._id }, restoreUpdate);
      await TeacherBooking.deleteMany({ defense: defense._id });
      if (oldBookings.length > 0) await TeacherBooking.insertMany(oldBookings);
      if (error.code === 11000) throw await raceConflict();
      throw error;
    }

    await audit("success", { fields: Object.keys(data).join(",") });
    await notifyDefenseChange({ defenseId: defense._id, kind: "updated" });
    return toAdminDefenseView(await loadDefense(defense._id));
  } catch (error) {
    if (error instanceof AppError) await audit("failure", { reason: error.reason ?? "rejected" });
    throw error;
  }
}

// ====================== CANCEL ======================
export async function cancelDefense({ admin, defenseId, comment, req }) {
  const defense = await Defense.findById(defenseId);
  if (!defense) throw new AppError("Resource not found.", 404);

  // Only if it is STILL scheduled: two simultaneous cancellations cannot both succeed
  const cancelled = await Defense.findOneAndUpdate(
    { _id: defense._id, status: SCHEDULED, active: true },
    { $set: { status: DEFENSE_STATUS.CANCELLED, active: false } },
    { new: true }
  );
  if (!cancelled) {
    await logAudit({
      req, actor: admin, action: "defense.cancel", outcome: "failure",
      resourceType: "defense", resourceId: defense._id, details: { reason: "not_cancellable" },
    });
    throw new AppError("Only a scheduled defense can be cancelled.", 409);
  }

  // The teachers are free again (the defense is already inactive: if this fails,
  // the slot stays blocked, which is the safe side)
  await TeacherBooking.deleteMany({ defense: defense._id });

  await logAudit({
    req, actor: admin, action: "defense.cancel", outcome: "success",
    resourceType: "defense", resourceId: defense._id, details: { comment },
  });
  await notifyDefenseChange({ defenseId: defense._id, kind: "cancelled" });
  return toAdminDefenseView(await loadDefense(defense._id));
}

// ====================== ADMIN LISTS ======================
export async function listDefenses({ status, from, to, room, teacher, q, page, limit }) {
  const filter = {};
  if (status) filter.status = status;
  if (room) filter.room = room;
  if (from || to) {
    const range = {};
    if (from) range.$gte = parseDay(from);
    if (to) range.$lte = parseDay(to);
    filter.date = mongoose.trusted(range);
  }

  const [defenses, grouped] = await Promise.all([
    Defense.find(filter).populate(POPULATE).lean(),
    Defense.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);

  let rows = defenses;
  if (teacher) {
    const wanted = teacher.toLowerCase();
    rows = rows.filter(
      (defense) =>
        String(defense.supervisor?._id) === wanted ||
        defense.jury.some((member) => String(member.teacher?._id) === wanted)
    );
  }
  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    rows = rows.filter((defense) => {
      const haystack = normalizeText(
        [nameOf(defense.student), defense.student?.studentNumber, defense.subject?.title, nameOf(defense.supervisor)].join(" ")
      );
      return words.every((word) => haystack.includes(word));
    });
  }
  rows.sort((a, b) => compareDefenses(a, b) || byText(nameOf(a.student) ?? "", nameOf(b.student) ?? ""));

  const counts = Object.fromEntries(Object.values(DEFENSE_STATUS).map((value) => [value, 0]));
  for (const { _id, count } of grouped) counts[_id] = count;

  return {
    items: rows.slice((page - 1) * limit, page * limit).map(toAdminDefenseView),
    page,
    limit,
    total: rows.length,
    pages: Math.max(1, Math.ceil(rows.length / limit)),
    counts,
  };
}

// The students who CAN be scheduled: assigned, 3 documents deposited, no defense yet
export async function listSchedulableAssignments() {
  const assignments = await Assignment.find({ academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE })
    .populate("student", "firstName lastName studentNumber formation specialty group")
    .populate("subject", "title")
    .populate("teacher", "firstName lastName")
    .lean();
  const ids = assignments.map((assignment) => assignment._id);

  const [documents, defenses] = await Promise.all([
    DocumentFile.find({ assignment: mongoose.trusted({ $in: ids }) }).select("assignment type").lean(),
    Defense.find({ assignment: mongoose.trusted({ $in: ids }), active: true }).select("assignment").lean(),
  ]);

  const typesByAssignment = new Map();
  for (const document of documents) {
    const key = String(document.assignment);
    typesByAssignment.set(key, [...(typesByAssignment.get(key) ?? []), document.type]);
  }
  const alreadyScheduled = new Set(defenses.map((defense) => String(defense.assignment)));

  return assignments
    .filter((assignment) => {
      const types = typesByAssignment.get(String(assignment._id)) ?? [];
      return REQUIRED_DOCUMENT_TYPES.every((type) => types.includes(type)) && !alreadyScheduled.has(String(assignment._id));
    })
    .map((assignment) => ({
      assignmentId: String(assignment._id),
      student: assignment.student
        ? {
            name: nameOf(assignment.student),
            studentNumber: assignment.student.studentNumber,
            formation: assignment.student.formation,
            specialty: assignment.student.specialty,
            group: assignment.student.group,
          }
        : null,
      subject: assignment.subject?.title ?? null,
      supervisor: { id: String(assignment.teacher?._id), name: nameOf(assignment.teacher) },
    }))
    .sort((a, b) => byText(a.student?.name ?? "", b.student?.name ?? ""));
}

// What is already taken on a date, per slot: lets the form grey out busy choices.
// (It is only a help: the server checks again when saving.)
export async function getAvailability({ date, exclude }) {
  const day = parseDay(date);
  const notSelf = (field) => (exclude ? { [field]: mongoose.trusted({ $ne: exclude }) } : {});

  const [defenses, bookings] = await Promise.all([
    Defense.find({ date: day, active: true, ...notSelf("_id") }).select("room timeSlot").lean(),
    TeacherBooking.find({ date: day, ...notSelf("defense") }).select("teacher timeSlot").lean(),
  ]);

  const slots = new Map();
  const entry = (slotId) => {
    const key = String(slotId);
    if (!slots.has(key)) slots.set(key, { timeSlotId: key, roomIds: [], teacherIds: [] });
    return slots.get(key);
  };
  for (const defense of defenses) entry(defense.timeSlot).roomIds.push(String(defense.room));
  for (const booking of bookings) entry(booking.timeSlot).teacherIds.push(String(booking.teacher));
  return { date, slots: [...slots.values()] };
}

// ====================== STUDENT AND TEACHER VIEWS ======================
export async function getStudentDefense(user) {
  const studentId = user.student?._id ?? user.student;
  const defense = await Defense.findOne({ student: studentId, active: true }).populate(POPULATE).lean();
  return defense ? toStudentDefenseView(defense) : null;
}

export async function listTeacherDefenses(user) {
  const teacherId = String(user.teacher?._id ?? user.teacher);
  const [asSupervisor, asJury] = await Promise.all([
    Defense.find({ supervisor: teacherId, active: true }).populate(POPULATE).lean(),
    Defense.find({ "jury.teacher": teacherId, active: true }).populate(POPULATE).lean(),
  ]);

  const unique = new Map();
  for (const defense of [...asSupervisor, ...asJury]) unique.set(String(defense._id), defense);
  return [...unique.values()].sort(compareDefenses).map((defense) => toTeacherDefenseView(defense, teacherId));
}
// One defense, for the edit form
export async function getDefenseForAdmin(defenseId) {
  const defense = await loadDefense(defenseId);
  if (!defense) throw new AppError("Resource not found.", 404);
  return toAdminDefenseView(defense);
}
// ====================== LIFE OF THE DEFENSE (Day 24) ======================

// "Réalisée": the defense took place (administrator). Only if its date has arrived.
export async function markDefenseCompleted({ admin, defenseId, req }) {
  const defense = await Defense.findById(defenseId);
  if (!defense) throw new AppError("Resource not found.", 404);

  const fail = async (message, reason) => {
    await logAudit({
      req, actor: admin, action: "defense.complete", outcome: "failure",
      resourceType: "defense", resourceId: defense._id, details: { reason },
    });
    throw reject(message, 409, reason);
  };
  if (!defense.active || defense.status !== SCHEDULED) {
    await fail("Only a scheduled defense can be marked as completed.", "not_scheduled");
  }
  if (!lifecycleFlags(defense).canMarkCompleted) {
    await fail("The defense has not taken place yet.", "not_yet");
  }

  // Only if it is STILL scheduled
  const updated = await Defense.findOneAndUpdate(
    { _id: defense._id, status: SCHEDULED, active: true },
    { $set: { status: DEFENSE_STATUS.COMPLETED, completedAt: new Date(), completedBy: admin._id } },
    { new: true }
  );
  if (!updated) await fail("Only a scheduled defense can be marked as completed.", "modified_in_meantime");

  await logAudit({
    req, actor: admin, action: "defense.complete", outcome: "success",
    resourceType: "defense", resourceId: defense._id,
  });
  return toAdminDefenseView(await loadDefense(defense._id));
}

// Archiving: the dossier becomes read-only, for good.
export async function archiveDefense({ admin, defenseId, req }) {
  const defense = await Defense.findById(defenseId);
  if (!defense) throw new AppError("Resource not found.", 404);

  const fail = async (message, reason) => {
    await logAudit({
      req, actor: admin, action: "defense.archive", outcome: "failure",
      resourceType: "defense", resourceId: defense._id, details: { reason },
    });
    throw reject(message, 409, reason);
  };
  if (defense.archivedAt) await fail("This dossier is already archived.", "already_archived");
  if (!defense.active || defense.status !== DEFENSE_STATUS.REPORT_DEPOSITED) {
    await fail("Only a defense whose report is deposited can be archived.", "not_ready");
  }

  const updated = await Defense.findOneAndUpdate(
    { _id: defense._id, active: true, status: DEFENSE_STATUS.REPORT_DEPOSITED, archivedAt: null },
    { $set: { archivedAt: new Date(), archivedBy: admin._id } },
    { new: true }
  );
  if (!updated) await fail("This dossier is already archived.", "already_archived");

  await logAudit({
    req, actor: admin, action: "defense.archive", outcome: "success",
    resourceType: "defense", resourceId: defense._id,
  });
  await notifyDefenseArchived({ defenseId: defense._id });
  return toAdminDefenseView(await loadDefense(defense._id));
}

// The archive: one line per archived PFE, with its four documents
export async function listArchive({ q, page, limit }) {
  const candidates = await Defense.find({ status: DEFENSE_STATUS.REPORT_DEPOSITED, active: true })
    .populate(POPULATE).lean();
  let rows = candidates.filter((defense) => defense.archivedAt);

  const documents = await DocumentFile.find({
    assignment: mongoose.trusted({ $in: rows.map((defense) => defense.assignment) }),
  }).select("assignment type currentVersion").lean();
  const byAssignment = new Map();
  for (const document of documents) {
    const key = String(document.assignment);
    if (!byAssignment.has(key)) byAssignment.set(key, new Map());
    byAssignment.get(key).set(document.type, { id: String(document._id), currentVersion: document.currentVersion });
  }

  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    rows = rows.filter((defense) => {
      const haystack = normalizeText(
        [nameOf(defense.student), defense.student?.studentNumber, defense.subject?.title, nameOf(defense.supervisor)].join(" ")
      );
      return words.every((word) => haystack.includes(word));
    });
  }
  rows.sort((a, b) => b.archivedAt.getTime() - a.archivedAt.getTime());

  const items = rows.slice((page - 1) * limit, page * limit).map((defense) => {
    const own = byAssignment.get(String(defense.assignment)) ?? new Map();
    return {
      id: String(defense._id),
      archivedAt: defense.archivedAt,
      defenseDate: dayText(defense.date),
      student: defense.student
        ? {
            name: nameOf(defense.student),
            studentNumber: defense.student.studentNumber,
            formation: defense.student.formation,
            specialty: defense.student.specialty,
            group: defense.student.group,
          }
        : null,
      subject: defense.subject?.title ?? null,
      supervisor: nameOf(defense.supervisor),
      jury: defense.jury.map((member) => ({ name: nameOf(member.teacher), role: member.role })),
      documents: Object.fromEntries(Object.keys(DOCUMENT_INFO).map((type) => [type, own.get(type) ?? null])),
    };
  });

  return { items, page, limit, total: rows.length, pages: Math.max(1, Math.ceil(rows.length / limit)) };
}

// Report deposit, step 1 (BEFORE the file is read): may this person deposit the
// report of this defense now? Returns the context for storeDocumentVersion().
export async function prepareReportDeposit({ user, defenseId, req }) {
  const defense = await Defense.findById(defenseId);
  if (!defense || !defense.active) throw new AppError("Resource not found.", 404);

  // A teacher must be the PRESIDENT of THIS jury: anybody else "does not see" the defense
  if (user.role === ROLES.TEACHER) {
    const teacherId = String(user.teacher?._id ?? user.teacher);
    const isPresident = defense.jury.some(
      (member) => member.role === JURY_ROLE.PRESIDENT && String(member.teacher) === teacherId
    );
    if (!isPresident) throw new AppError("Resource not found.", 404);
  }

  const flags = lifecycleFlags(defense);
  const refuse = async (message, reason) => {
    await logAudit({
      req, actor: user, action: "defense.report", outcome: "failure",
      resourceType: "defense", resourceId: defense._id, details: { reason },
    });
    throw reject(message, 409, reason);
  };
  if (!flags.canDepositReport) {
    if (flags.archived) await refuse("This dossier is archived: the report can no longer be changed.", "archived");
    await refuse("The defense has not taken place yet: the report cannot be deposited.", "not_yet");
  }

  const assignment = await Assignment.findById(defense.assignment);
  if (!assignment) throw new AppError("Resource not found.", 404);
  const document = await DocumentFile.findOne({ assignment: assignment._id, type: DOCUMENT_TYPE.DEFENSE_REPORT });
  if (document && document.versions.length >= DOCUMENT_RULES.MAX_VERSIONS) {
    await refuse(`This document reached its maximum of ${DOCUMENT_RULES.MAX_VERSIONS} versions.`, "max_versions");
  }
  return { assignment, type: DOCUMENT_TYPE.DEFENSE_REPORT, document, defenseId: defense._id, defense };
}

// Report deposit, step 2 (AFTER the file is stored): the defense moves to "rapport déposé"
// (and to "réalisée" on the way, if nobody marked it yet).
export async function finalizeReportDeposit({ defense, user, saved, replaced, req }) {
  const now = new Date();
  const set = { reportDocument: saved._id, reportVersion: saved.currentVersion };
  if (defense.status !== DEFENSE_STATUS.REPORT_DEPOSITED) {
    set.status = DEFENSE_STATUS.REPORT_DEPOSITED;
    set.reportDepositedAt = now;
    if (defense.status === SCHEDULED) {
      set.completedAt = now;
      set.completedBy = user._id;
    }
  }
  await Defense.updateOne({ _id: defense._id, active: true }, { $set: set });

  await logAudit({
    req, actor: user, action: "defense.report_deposit", outcome: "success",
    resourceType: "defense", resourceId: defense._id, details: { replaced, version: saved.currentVersion },
  });
  await notifyDefenseReport({ defenseId: defense._id, depositorId: user._id });
}