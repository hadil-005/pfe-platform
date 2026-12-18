// =====================================================
// backend/tests/defenses.test.js
// Defense scheduling: every rule, conflicts (room, teachers in any role),
// simultaneous requests, modification and cancellation (with rollback),
// lists, student and teacher views, notifications, audit.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import fs from "node:fs/promises";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import {
  Student, Subject, Application, Assignment, Teacher, Room, TimeSlot, Defense,
  TeacherBooking, DocumentFile, Notification, AuditLog,
} from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import {
  resetDatabase, createFixtures, createTeacherAccount, loginAs, withSession, ORIGIN,
} from "./helpers.js";

const BASE = "/api/admin/defenses";
const TYPES = ["defense_authorization", "final_thesis", "plagiarism_report"];

let fx;
let admin;
let ctx; // { jury: [8 teachers], room1, room2, slot1, slot2 }
let counter = 0;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));

  const jury = await Teacher.create(
    Array.from({ length: 8 }, (_, index) => ({
      teacherNumber: `J${index + 1}`, firstName: `Jury${index + 1}`, lastName: "Test",
      email: `jury${index + 1}@test.local`, department: "Informatique",
      canBeJuryMember: true, canBeJuryPresident: index < 7,
    }))
  );
  const [room1, room2] = await Room.create([{ name: "Salle 1" }, { name: "Salle 2" }]);
  const [slot1, slot2] = await TimeSlot.create([
    { label: "Matin 1", startTime: "08:30", endTime: "09:30" },
    { label: "Matin 2", startTime: "09:30", endTime: "10:30" },
  ]);
  ctx = { jury, room1, room2, slot1, slot2 };
});
afterEach(async () => {
  if (!env.UPLOAD_DIR.includes("pfe-test-uploads")) {
    throw new Error(`Refusing to clean "${env.UPLOAD_DIR}": it is not a test folder.`);
  }
  await fs.rm(env.UPLOAD_DIR, { recursive: true, force: true });
});

// ---------- Helpers ----------
// A date N days from today, as "YYYY-MM-DD" (tests never depend on today's date)
const iso = (days) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

async function makeStudent() {
  counter += 1;
  return Student.create({
    studentNumber: `W${counter}`, firstName: `Prenom${counter}`, lastName: `Nom${counter}`,
    email: `w${counter}@test.local`, formation: "Master 2", specialty: "GL", group: "G1",
  });
}

// An assignment, with its 3 documents unless complete is false (or a list of missing types)
async function makeAssignment({ studentRecord = fx.student, teacherId = fx.teacher._id, missing = [] } = {}) {
  counter += 1;
  const subject = await Subject.create({
    teacher: teacherId, title: `Sujet de test ${counter}`, domain: SUBJECT_DOMAINS[0],
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique.", objectives: "Objectifs.", technologies: ["Python"],
    maxStudents: 1, status: "validated", academicYear: RULES.CURRENT_ACADEMIC_YEAR,
  });
  const application = await Application.create({ student: studentRecord._id, subject: subject._id, status: "accepted" });
  const assignment = await Assignment.create({
    student: studentRecord._id, subject: subject._id, teacher: teacherId,
    application: application._id, assignedBy: fx.admin._id,
  });
  for (const type of TYPES.filter((item) => !missing.includes(item))) {
    await DocumentFile.create({
      assignment: assignment._id, student: studentRecord._id, subject: subject._id, supervisor: teacherId,
      type, currentVersion: 1,
      versions: [{
        versionNumber: 1, storedFileName: "x.pdf", originalFileName: "x.pdf",
        mimeType: "application/pdf", sizeBytes: 10, sha256: "a".repeat(64), uploadedBy: fx.admin._id,
      }],
    });
  }
  return assignment;
}

// Two assignments with different students and supervisors
const makeTwoAssignments = async () => [
  await makeAssignment(),
  await makeAssignment({ studentRecord: fx.studentWithoutAccount, teacherId: fx.teacherWithoutAccount._id }),
];

const ids = (...teachers) => teachers.map((teacher) => String(teacher._id));

// The body of a scheduling request. juryIdx: indexes in ctx.jury
function body(assignment, { juryIdx = [0, 1, 2], presidentIdx, jury, president, ...overrides } = {}) {
  const juryIds = jury ?? juryIdx.map((index) => String(ctx.jury[index]._id));
  return {
    assignmentId: String(assignment._id),
    date: iso(30),
    timeSlotId: String(ctx.slot1._id),
    roomId: String(ctx.room1._id),
    jury: juryIds,
    presidentId: president ?? juryIds[presidentIdx ?? 0],
    ...overrides,
  };
}
const schedule = (assignment, options) => admin.post(BASE, body(assignment, options));

const attach = (req, buffer) => req.attach("file", buffer, { filename: "doc.pdf", contentType: "application/pdf" });
const makePdf = () => Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n", "latin1");

describe("Access control", () => {
  it("refuses visitors, teachers and students on every admin route", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;
    const calls = [
      ["get", BASE], ["get", `${BASE}/schedulable`], ["get", `${BASE}/availability?date=${iso(5)}`],
      ["post", BASE], ["patch", `${BASE}/${created.id}`], ["post", `${BASE}/${created.id}/cancel`],
    ];
    for (const [method, url] of calls) {
      expect((await request(app)[method](url).set("Origin", ORIGIN)).status).toBe(401);
    }
    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const student = withSession(await loginAs(fx.studentUser.email));
    for (const session of [teacher, student]) {
      expect((await session.get(BASE)).status).toBe(403);
      expect((await session.get(`${BASE}/schedulable`)).status).toBe(403);
      expect((await session.post(BASE, body(assignment))).status).toBe(403);
      expect((await session.patch(`${BASE}/${created.id}`, { adminNotes: "x" })).status).toBe(403);
      expect((await session.post(`${BASE}/${created.id}/cancel`, {})).status).toBe(403);
    }
    expect((await Defense.findById(created.id)).status).toBe("scheduled");
  });
});

describe("Scheduling a defense", () => {
  it("schedules it and books the supervisor and the three jury members", async () => {
    const [assignment] = await makeTwoAssignments();
    const res = await schedule(assignment, { adminNotes: "Prévoir un projecteur." });
    expect(res.status).toBe(201);

    const { defense } = res.body;
    expect(Object.keys(defense).sort()).toEqual([
      "adminNotes", "canModify", "date", "id", "jury", "room", "status", "student", "subject", "supervisor", "timeSlot",
    ]);
    expect(defense).toMatchObject({
      status: "scheduled", date: iso(30), canModify: true, adminNotes: "Prévoir un projecteur.",
      supervisor: "Teacher1 Test", room: { name: "Salle 1" }, timeSlot: { label: "Matin 1", startTime: "08:30" },
    });
    expect(defense.jury.map((member) => member.role)).toEqual(["president", "member", "member"]);
    expect(Object.keys(defense.jury[0]).sort()).toEqual(["name", "role", "teacherId"]);
    expect(Object.keys(defense.student).sort()).toEqual(["formation", "group", "name", "specialty", "studentNumber"]);

    // 4 teachers booked: the supervisor and the 3 jury members
    const bookings = await TeacherBooking.find({ defense: defense.id });
    expect(bookings).toHaveLength(4);
    expect(bookings.find((booking) => String(booking.teacher) === String(fx.teacher._id)).role).toBe("supervisor");
  });

  it("gives a supervisor who is also on the jury a single booking", async () => {
    const [assignment] = await makeTwoAssignments();
    const res = await schedule(assignment, { jury: [String(fx.teacher._id), String(ctx.jury[1]._id), String(ctx.jury[2]._id)], president: String(ctx.jury[1]._id) });
    expect(res.status).toBe(201);
    const bookings = await TeacherBooking.find({ defense: res.body.defense.id });
    expect(bookings).toHaveLength(3);
    expect(bookings.find((booking) => String(booking.teacher) === String(fx.teacher._id)).role).toBe("member");
  });

  it("refuses invalid data and unknown fields", async () => {
    const [assignment] = await makeTwoAssignments();
    const [a, b, c, d] = ctx.jury.map((teacher) => String(teacher._id));
    const bad = [
      { date: "2027-02-30" }, { date: "15/06/2027" }, { date: "" },
      { jury: [a, b] }, { jury: [a, b, c, d] }, { jury: [a, a, b] },
      { jury: [a, b, c], president: d },
      { timeSlotId: "bad" }, { roomId: "bad" }, { assignmentId: "bad" },
      { adminNotes: "x".repeat(1001) }, { status: "completed" }, { student: a },
    ];
    for (const overrides of bad) {
      expect((await schedule(assignment, overrides)).status).toBe(400);
    }
    expect(await Defense.countDocuments({})).toBe(0);
    expect(await TeacherBooking.countDocuments({})).toBe(0);
  });

  it("answers 404 for an unknown or inactive assignment", async () => {
    const [assignment] = await makeTwoAssignments();
    expect((await schedule(assignment, { assignmentId: "aaaaaaaaaaaaaaaaaaaaaaaa" })).status).toBe(404);
    await Assignment.updateOne({ _id: assignment._id }, { $set: { status: "cancelled" } });
    expect((await schedule(assignment)).status).toBe(404);
  });

  it("refuses a dossier that lacks any one of the three documents", async () => {
    for (const missing of TYPES) {
      const assignment = await makeAssignment({ missing: [missing] });
      const res = await schedule(assignment);
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/dossier is incomplete/i);
      await Assignment.updateOne({ _id: assignment._id }, { $set: { status: "cancelled" } });
      await Application.deleteMany({});
    }
    expect(await Defense.countDocuments({})).toBe(0);
  });

  it("refuses dates in the past or too far away", async () => {
    const [assignment] = await makeTwoAssignments();
    expect((await schedule(assignment, { date: iso(-1) })).status).toBe(400);
    expect((await schedule(assignment, { date: iso(500) })).status).toBe(400);
    expect((await schedule(assignment, { date: iso(0) })).status).toBe(201); // today is allowed
  });

  it("allows only one defense per student, until it is cancelled", async () => {
    const [assignment] = await makeTwoAssignments();
    const first = await schedule(assignment);
    expect(first.status).toBe(201);
    expect((await schedule(assignment, { date: iso(31), juryIdx: [3, 4, 5] })).status).toBe(409);

    await admin.post(`${BASE}/${first.body.defense.id}/cancel`, {});
    expect((await schedule(assignment, { date: iso(31), juryIdx: [3, 4, 5] })).status).toBe(201);
  });

  it("refuses a room or a time slot that is inactive or unknown", async () => {
    const [assignment] = await makeTwoAssignments();
    await Room.updateOne({ _id: ctx.room1._id }, { $set: { isActive: false } });
    expect((await schedule(assignment)).status).toBe(409);
    await TimeSlot.updateOne({ _id: ctx.slot1._id }, { $set: { isActive: false } });
    expect((await schedule(assignment, { roomId: String(ctx.room2._id) })).status).toBe(409);
    expect((await schedule(assignment, { roomId: "aaaaaaaaaaaaaaaaaaaaaaaa" })).status).toBe(409);
  });

  it("refuses teachers who are not authorized to sit on a jury or to preside it", async () => {
    const [assignment] = await makeTwoAssignments();
    await Teacher.updateOne({ _id: ctx.jury[1]._id }, { $set: { canBeJuryMember: false } });
    const notMember = await schedule(assignment);
    expect(notMember.status).toBe(409);
    expect(notMember.body.message).toMatch(/not authorized to sit/i);

    await Teacher.updateOne({ _id: ctx.jury[7]._id }, { $set: { canBeJuryMember: true } });
    const notPresident = await schedule(assignment, { juryIdx: [7, 3, 4] }); // jury[7] cannot preside
    expect(notPresident.status).toBe(409);
    expect(notPresident.body.message).toMatch(/not authorized to preside/i);

    const unknown = await schedule(assignment, {
      jury: [String(ctx.jury[3]._id), String(ctx.jury[4]._id), "aaaaaaaaaaaaaaaaaaaaaaaa"], presidentIdx: 0,
    });
    expect(unknown.status).toBe(409);
    expect(await Defense.countDocuments({})).toBe(0);
  });
});

describe("Conflicts", () => {
  it("refuses a room that is already taken, and lists the conflict", async () => {
    const [a, b] = await makeTwoAssignments();
    await schedule(a);
    const res = await schedule(b, { juryIdx: [3, 4, 5] });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Scheduling conflict.");
    expect(res.body.details).toEqual([{ kind: "room", name: "Salle 1" }]);
    expect(await Defense.countDocuments({ active: true })).toBe(1);

    // A different room, slot or date is fine
    expect((await schedule(b, { juryIdx: [3, 4, 5], roomId: String(ctx.room2._id) })).status).toBe(201);
  });

  it("accepts the same room at another slot or another date", async () => {
    const [a, b] = await makeTwoAssignments();
    await schedule(a);
    expect((await schedule(b, { juryIdx: [3, 4, 5], timeSlotId: String(ctx.slot2._id) })).status).toBe(201);
    const c = await makeAssignment({ studentRecord: await makeStudent(), teacherId: ctx.jury[7]._id });
    expect((await schedule(c, { juryIdx: [3, 4, 5], date: iso(31) })).status).toBe(201);
  });

  it("refuses a jury member who is busy in another jury", async () => {
    const [a, b] = await makeTwoAssignments();
    await schedule(a);
    const res = await schedule(b, { juryIdx: [2, 4, 5], presidentIdx: 1, roomId: String(ctx.room2._id) });
    expect(res.status).toBe(409);
    expect(res.body.details).toEqual([{ kind: "teacher", name: "Jury3 Test" }]);
  });

  it("refuses a supervisor who is busy as a jury member elsewhere", async () => {
    const [a, b] = await makeTwoAssignments();
    // b's supervisor (teacherWithoutAccount) sits on a's jury
    await schedule(a, { jury: [String(fx.teacherWithoutAccount._id), String(ctx.jury[1]._id), String(ctx.jury[2]._id)], president: String(ctx.jury[1]._id) });
    const res = await schedule(b, { juryIdx: [3, 4, 5], roomId: String(ctx.room2._id) });
    expect(res.status).toBe(409);
    expect(res.body.details).toEqual([{ kind: "teacher", name: "Teacher2 Test" }]);
  });

  it("refuses a jury member who is busy as a supervisor elsewhere", async () => {
    const [a, b] = await makeTwoAssignments();
    await schedule(a); // a's supervisor: fx.teacher
    const res = await schedule(b, {
      jury: [String(fx.teacher._id), String(ctx.jury[4]._id), String(ctx.jury[5]._id)],
      president: String(ctx.jury[4]._id), roomId: String(ctx.room2._id),
    });
    expect(res.status).toBe(409);
    expect(res.body.details).toEqual([{ kind: "teacher", name: "Teacher1 Test" }]);
  });

  it("reports every conflict at once", async () => {
    const [a, b] = await makeTwoAssignments();
    await schedule(a);
    const res = await schedule(b, { juryIdx: [0, 1, 5], presidentIdx: 0 }); // same room + 2 busy teachers
    expect(res.status).toBe(409);
    expect(res.body.details.filter((item) => item.kind === "room")).toHaveLength(1);
    expect(res.body.details.filter((item) => item.kind === "teacher")).toHaveLength(2);
  });

  it("lets only one of two simultaneous requests win the same room", async () => {
    const [a, b] = await makeTwoAssignments();
    const results = await Promise.all([schedule(a), schedule(b, { juryIdx: [3, 4, 5] })]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await Defense.countDocuments({ active: true })).toBe(1);
    expect(await TeacherBooking.countDocuments({})).toBe(4);
  });

  it("lets only one win when the same teacher is claimed in two different roles", async () => {
    const [a, b] = await makeTwoAssignments();
    // a: fx.teacher supervises; b: fx.teacher sits on the jury. Different rooms.
    const results = await Promise.all([
      schedule(a),
      schedule(b, {
        jury: [String(fx.teacher._id), String(ctx.jury[3]._id), String(ctx.jury[4]._id)],
        president: String(ctx.jury[3]._id), roomId: String(ctx.room2._id),
      }),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);

    // The loser left nothing behind: no defense, no booking
    const survivors = await Defense.find({ active: true });
    expect(survivors).toHaveLength(1);
    const bookings = await TeacherBooking.find({});
    expect(bookings).toHaveLength(4);
    expect(bookings.every((booking) => String(booking.defense) === String(survivors[0]._id))).toBe(true);
  });
});

describe("Locking the dossier", () => {
  it("locks the documents while the defense exists, and unlocks them when it is cancelled", async () => {
    const [assignment] = await makeTwoAssignments();
    const student = withSession(await loginAs(fx.studentUser.email));
    const upload = () => attach(student.post("/api/student/dossier/final_thesis"), makePdf());

    const created = (await schedule(assignment)).body.defense;
    const locked = await upload();
    expect(locked.status).toBe(409);
    expect(locked.body.message).toMatch(/locked/i);

    await admin.post(`${BASE}/${created.id}/cancel`, {});
    expect((await upload()).status).toBe(201);
  });
});

describe("Modifying a defense", () => {
  it("changes the date, the slot, the room and the notes, and moves the bookings", async () => {
    const assignment = await makeAssignment();
    const created = (await schedule(assignment)).body.defense;

    const res = await admin.patch(`${BASE}/${created.id}`, {
      date: iso(40), timeSlotId: String(ctx.slot2._id), roomId: String(ctx.room2._id), adminNotes: "Nouvelle salle.",
    });
    expect(res.status).toBe(200);
    expect(res.body.defense).toMatchObject({
      date: iso(40), room: { name: "Salle 2" }, timeSlot: { label: "Matin 2" }, adminNotes: "Nouvelle salle.",
    });
    const bookings = await TeacherBooking.find({ defense: created.id });
    expect(bookings).toHaveLength(4);
    expect(bookings.every((booking) => String(booking.timeSlot) === String(ctx.slot2._id))).toBe(true);

    // The old slot is free again for other defenses
    const other = await makeAssignment({ studentRecord: fx.studentWithoutAccount, teacherId: fx.teacherWithoutAccount._id });
    expect((await schedule(other)).status).toBe(201);
  });

  it("changes the jury and the president, and frees the teacher who left", async () => {
    const [assignment, other] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;

    const res = await admin.patch(`${BASE}/${created.id}`, { jury: ids(ctx.jury[3], ctx.jury[1], ctx.jury[2]), presidentId: String(ctx.jury[3]._id) });
    expect(res.status).toBe(200);
    expect(res.body.defense.jury.map((member) => member.role)).toEqual(["president", "member", "member"]);

    // jury[0] left: he can now be booked at the same moment elsewhere
    const next = await schedule(other, { jury: ids(ctx.jury[0], ctx.jury[4], ctx.jury[5]), president: String(ctx.jury[0]._id), roomId: String(ctx.room2._id) });
    expect(next.status).toBe(201);
  });

  it("does not conflict with itself", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;
    const res = await admin.patch(`${BASE}/${created.id}`, { adminNotes: "Juste une note." });
    expect(res.status).toBe(200);
    expect(await TeacherBooking.countDocuments({ defense: created.id })).toBe(4);
  });

  it("refuses a conflicting change and leaves everything as it was", async () => {
    const [a, b] = await makeTwoAssignments();
    const first = (await schedule(a)).body.defense;
    const second = (await schedule(b, { juryIdx: [3, 4, 5], roomId: String(ctx.room2._id) })).body.defense;

    // b tries to take a's room, and a's jury member
    const res = await admin.patch(`${BASE}/${second.id}`, { roomId: String(ctx.room1._id), jury: ids(ctx.jury[0], ctx.jury[4], ctx.jury[5]), presidentId: String(ctx.jury[0]._id) });
    expect(res.status).toBe(409);
    expect(res.body.details.map((item) => item.kind).sort()).toEqual(["room", "teacher"]);

    const stored = await Defense.findById(second.id);
    expect(String(stored.room)).toBe(String(ctx.room2._id));
    expect(stored.jury.map((member) => String(member.teacher))).toEqual(ids(ctx.jury[3], ctx.jury[4], ctx.jury[5]));
    expect(await TeacherBooking.countDocuments({ defense: second.id })).toBe(4);
    expect(await TeacherBooking.countDocuments({ defense: first.id })).toBe(4);
  });

  it("puts everything back when a simultaneous booking wins the teacher", async () => {
    const [a, b] = await makeTwoAssignments();
    const first = (await schedule(a)).body.defense; // books fx.teacher at slot1
    const second = (await schedule(b, { juryIdx: [3, 4, 5], timeSlotId: String(ctx.slot2._id) })).body.defense;

    // Moving b to slot1 with a jury member busy at slot1 is refused at the check...
    const res = await admin.patch(`${BASE}/${second.id}`, {
      timeSlotId: String(ctx.slot1._id), roomId: String(ctx.room2._id),
      jury: ids(fx.teacher, ctx.jury[4], ctx.jury[5]), presidentId: String(ctx.jury[4]._id),
    });
    expect(res.status).toBe(409);
    // ...and b is untouched
    const stored = await Defense.findById(second.id);
    expect(String(stored.timeSlot)).toBe(String(ctx.slot2._id));
    const bookings = await TeacherBooking.find({ defense: second.id });
    expect(bookings).toHaveLength(4);
    expect(bookings.every((booking) => String(booking.timeSlot) === String(ctx.slot2._id))).toBe(true);
    expect(await TeacherBooking.countDocuments({ defense: first.id })).toBe(4);
  });

  it("keeps a member who lost his eligibility, but refuses a new ineligible one", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;

    await Teacher.updateOne({ _id: ctx.jury[1]._id }, { $set: { canBeJuryMember: false } });
    expect((await admin.patch(`${BASE}/${created.id}`, { adminNotes: "Rien ne change." })).status).toBe(200);

    await Teacher.updateOne({ _id: ctx.jury[6]._id }, { $set: { canBeJuryMember: false } });
    const res = await admin.patch(`${BASE}/${created.id}`, { jury: ids(ctx.jury[0], ctx.jury[1], ctx.jury[6]) });
    expect(res.status).toBe(409);
  });

  it("refuses changes to a cancelled defense, empty changes, unknown and malformed identifiers", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;

    expect((await admin.patch(`${BASE}/${created.id}`, {})).status).toBe(400);
    expect((await admin.patch(`${BASE}/${created.id}`, { assignmentId: String(assignment._id) })).status).toBe(400);
    expect((await admin.patch(`${BASE}/${created.id}`, { date: iso(-3) })).status).toBe(400);
    expect((await admin.patch(`${BASE}/${created.id}`, { presidentId: String(ctx.jury[5]._id) })).status).toBe(400);
    expect((await admin.patch(`${BASE}/not-an-id`, { adminNotes: "x" })).status).toBe(400);
    expect((await admin.patch(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa`, { adminNotes: "x" })).status).toBe(404);

    await admin.post(`${BASE}/${created.id}/cancel`, {});
    expect((await admin.patch(`${BASE}/${created.id}`, { adminNotes: "Trop tard" })).status).toBe(409);
  });
});

describe("Cancelling a defense", () => {
  it("cancels it, frees the teachers and the room, and removes it from the active ones", async () => {
    const [a, b] = await makeTwoAssignments();
    const created = (await schedule(a)).body.defense;

    const res = await admin.post(`${BASE}/${created.id}/cancel`, { comment: "Jury indisponible." });
    expect(res.status).toBe(200);
    expect(res.body.defense).toMatchObject({ status: "cancelled", canModify: false });
    expect((await Defense.findById(created.id)).active).toBe(false);
    expect(await TeacherBooking.countDocuments({ defense: created.id })).toBe(0);

    // Same room, slot and jury are free for another defense
    expect((await schedule(b)).status).toBe(201);
  });

  it("refuses to cancel twice, an unknown defense, and an oversized comment", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;
    expect((await admin.post(`${BASE}/${created.id}/cancel`, { comment: "x".repeat(1001) })).status).toBe(400);
    expect((await admin.post(`${BASE}/${created.id}/cancel`, { status: "scheduled" })).status).toBe(400);
    expect((await admin.post(`${BASE}/${created.id}/cancel`, {})).status).toBe(200);
    expect((await admin.post(`${BASE}/${created.id}/cancel`, {})).status).toBe(409);
    expect((await admin.post(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa/cancel`, {})).status).toBe(404);
  });

  it("lets only one of two simultaneous cancellations succeed", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;
    const results = await Promise.all([
      admin.post(`${BASE}/${created.id}/cancel`, {}), admin.post(`${BASE}/${created.id}/cancel`, {}),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  });
});

describe("Lists for the administrator", () => {
  it("lists defenses by date and time, with counters, and filters them", async () => {
    const [a, b] = await makeTwoAssignments();
    const c = await makeAssignment({ studentRecord: await makeStudent(), teacherId: ctx.jury[7]._id });
    await schedule(a, { date: iso(40) });
    const second = (await schedule(b, { juryIdx: [3, 4, 5], date: iso(20), timeSlotId: String(ctx.slot2._id) })).body.defense;
    const third = (await schedule(c, { juryIdx: [3, 4, 5], date: iso(20) })).body.defense;
    await admin.post(`${BASE}/${third.id}/cancel`, {});

    const all = await admin.get(BASE);
    expect(all.body.total).toBe(3);
    expect(all.body.counts).toMatchObject({ scheduled: 2, cancelled: 1, completed: 0 });
    expect(all.body.items[0].id).toBe(third.id);

    const query = async (params) => (await admin.get(`${BASE}?${new URLSearchParams(params)}`)).body;
    expect((await query({ status: "scheduled" })).total).toBe(2);
    expect((await query({ room: String(ctx.room1._id) })).total).toBe(3);
    expect((await query({ from: iso(30), to: iso(50) })).total).toBe(1);
    expect((await query({ teacher: String(ctx.jury[3]._id) })).total).toBe(2);
    expect((await query({ teacher: String(fx.teacher._id) })).total).toBe(1);
    expect((await query({ q: "Student1" })).total).toBe(1);
    expect((await query({ limit: "2", page: "2" })).items).toHaveLength(1);
  });

  it("refuses invalid filters", async () => {
    for (const params of [
      "status=nope", "from=2027-02-30", "from=2027-06-02&to=2027-06-01", "room=bad",
      "teacher=bad", "foo=1", "limit=101", "page=0",
    ]) {
      expect((await admin.get(`${BASE}?${params}`)).status).toBe(400);
    }
  });

  it("lists only the students who can be scheduled", async () => {
    const complete = await makeAssignment();
    await makeAssignment({ studentRecord: fx.studentWithoutAccount, teacherId: fx.teacherWithoutAccount._id, missing: ["final_thesis"] });
    const scheduled = await makeAssignment({ studentRecord: await makeStudent(), teacherId: ctx.jury[7]._id });
    await schedule(scheduled, { juryIdx: [3, 4, 5] });

    const res = await admin.get(`${BASE}/schedulable`);
    expect(res.body.items.map((item) => item.assignmentId)).toEqual([String(complete._id)]);
    expect(Object.keys(res.body.items[0]).sort()).toEqual(["assignmentId", "student", "subject", "supervisor"]);
    expect(res.body.items[0].supervisor).toEqual({ id: String(fx.teacher._id), name: "Teacher1 Test" });
  });

  it("tells what is taken on a date, and ignores a defense that is being edited", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment, { date: iso(30) })).body.defense;

    const res = await admin.get(`${BASE}/availability?date=${iso(30)}`);
    expect(res.body.slots).toHaveLength(1);
    expect(res.body.slots[0]).toMatchObject({ timeSlotId: String(ctx.slot1._id), roomIds: [String(ctx.room1._id)] });
    expect(res.body.slots[0].teacherIds).toHaveLength(4);

    expect((await admin.get(`${BASE}/availability?date=${iso(31)}`)).body.slots).toEqual([]);
    expect((await admin.get(`${BASE}/availability?date=${iso(30)}&exclude=${created.id}`)).body.slots).toEqual([]);
    expect((await admin.get(`${BASE}/availability`)).status).toBe(400);
    expect((await admin.get(`${BASE}/availability?date=${iso(30)}&foo=1`)).status).toBe(400);
  });
});

describe("What students and teachers see", () => {
  it("shows a student his own defense, without the administrative notes", async () => {
    const [assignment] = await makeTwoAssignments();
    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await student.get("/api/student/defense")).body.defense).toBeNull();

    await schedule(assignment, { adminNotes: "NOTE-INTERNE" });
    const res = await student.get("/api/student/defense");
    expect(Object.keys(res.body.defense).sort()).toEqual([
      "date", "id", "jury", "room", "status", "subject", "supervisor", "timeSlot",
    ]);
    expect(res.body.defense.jury).toHaveLength(3);
    expect(JSON.stringify(res.body)).not.toContain("NOTE-INTERNE");

    // Another student sees nothing; roles are enforced
    const other = withSession(await loginAs((await createTeacherAccount(fx.teacherWithoutAccount)).email));
    expect((await other.get("/api/student/defense")).status).toBe(403);
  });

  it("hides a cancelled defense from the student", async () => {
    const [assignment] = await makeTwoAssignments();
    const student = withSession(await loginAs(fx.studentUser.email));
    const created = (await schedule(assignment)).body.defense;
    await admin.post(`${BASE}/${created.id}/cancel`, {});
    expect((await student.get("/api/student/defense")).body.defense).toBeNull();
  });

  it("shows each teacher the defenses he is involved in, with his roles", async () => {
    const [assignment] = await makeTwoAssignments();
    await schedule(assignment, { jury: [String(fx.teacher._id), String(ctx.jury[1]._id), String(ctx.jury[2]._id)], president: String(ctx.jury[1]._id) });

    const supervisor = withSession(await loginAs(fx.teacherUser.email));
    const mine = await supervisor.get("/api/teacher/defenses");
    expect(mine.body.items).toHaveLength(1);
    expect(mine.body.items[0].roles).toEqual(["supervisor", "member"]); // supervisor AND jury member
    expect(Object.keys(mine.body.items[0]).sort()).toEqual([
      "date", "id", "jury", "roles", "room", "status", "student", "subject", "supervisor", "timeSlot",
    ]);

    const president = withSession(await loginAs((await createTeacherAccount(ctx.jury[1])).email));
    expect((await president.get("/api/teacher/defenses")).body.items[0].roles).toEqual(["president"]);

    const outsider = withSession(await loginAs((await createTeacherAccount(fx.teacherWithoutAccount)).email));
    expect((await outsider.get("/api/teacher/defenses")).body.items).toEqual([]);
    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await student.get("/api/teacher/defenses")).status).toBe(403);
  });
});

describe("Notifications", () => {
  it("tells the student, the supervisor and the jury when a defense is scheduled, changed or cancelled", async () => {
    const [assignment] = await makeTwoAssignments();
    const juryUser = await createTeacherAccount(ctx.jury[0]);

    const created = (await schedule(assignment)).body.defense;
   const typesOf = async (user) =>
  (await Notification.find({ user: user._id }).sort({ _id: 1 }).lean()).map((n) => n.type);

    expect(await typesOf(fx.studentUser)).toEqual(["defense_scheduled"]);
    expect(await typesOf(fx.teacherUser)).toEqual(["defense_scheduled"]);
    expect(await typesOf(juryUser)).toEqual(["defense_scheduled"]);

    const [forStudent] = await Notification.find({ user: fx.studentUser._id }).lean();
    expect(forStudent.message).toContain("Salle 1");
    expect(forStudent.message).toContain("08:30");
    expect(forStudent.link).toBe("/etudiant/soutenance");
    const [forJury] = await Notification.find({ user: juryUser._id }).lean();
    expect(forJury.message).toContain("président du jury");
    expect(forJury.link).toBe("/enseignant/soutenances");

    await admin.patch(`${BASE}/${created.id}`, { timeSlotId: String(ctx.slot2._id) });
    await admin.post(`${BASE}/${created.id}/cancel`, { comment: "Motif privé" });
    expect(await typesOf(fx.studentUser)).toEqual(["defense_scheduled", "defense_updated", "defense_cancelled"]);
    expect(JSON.stringify(await Notification.find({}).lean())).not.toContain("Motif privé");
  });
});

describe("Audit trail", () => {
  it("records successes and refusals with their reason", async () => {
    const [a, b] = await makeTwoAssignments();
    const created = (await schedule(a)).body.defense;
    await schedule(b, { juryIdx: [3, 4, 5] }); // room conflict
    await schedule(await makeAssignment({ studentRecord: await makeStudent(), missing: ["final_thesis"], teacherId: ctx.jury[7]._id }), { juryIdx: [3, 4, 5], roomId: String(ctx.room2._id) });
    await admin.patch(`${BASE}/${created.id}`, { adminNotes: "note" });
    await admin.post(`${BASE}/${created.id}/cancel`, { comment: "annulée" });

    const logs = await AuditLog.find({}).lean();
    const find = (action, outcome) => logs.filter((log) => log.action === action && log.outcome === outcome);
    expect(find("defense.schedule", "success")).toHaveLength(1);
    const reasons = find("defense.schedule", "failure").map((log) => log.details.reason).sort();
    expect(reasons).toEqual(["conflict", "dossier_incomplete"]);
    expect(find("defense.update", "success")).toHaveLength(1);
    expect(find("defense.cancel", "success")[0].details.comment).toBe("annulée");
    expect(String(find("defense.schedule", "success")[0].actor)).toBe(String(fx.admin._id));
  });
});
describe("One defense (edit form)", () => {
  it("returns one defense to the administrator, and refuses anybody else", async () => {
    const [assignment] = await makeTwoAssignments();
    const created = (await schedule(assignment)).body.defense;

    const res = await admin.get(`${BASE}/${created.id}`);
    expect(res.status).toBe(200);
    expect(res.body.defense).toEqual(created);

    expect((await admin.get(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa`)).status).toBe(404);
    expect((await admin.get(`${BASE}/not-an-id`)).status).toBe(400);
    const teacher = withSession(await loginAs(fx.teacherUser.email));
    expect((await teacher.get(`${BASE}/${created.id}`)).status).toBe(403);
  });
});