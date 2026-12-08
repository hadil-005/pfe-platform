// =====================================================
// backend/tests/adminDossiers.test.js
// The administrator's dossier tracking table and the reminder.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import {
  Student, Subject, Application, Assignment, Teacher, Room, TimeSlot, Defense,
  DocumentFile, Notification, AuditLog,
} from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

const BASE = "/api/admin/dossiers";
const query = (params) => `${BASE}?${new URLSearchParams(params)}`;
const AUTH = "defense_authorization";
const THESIS = "final_thesis";
const PLAGIARISM = "plagiarism_report";

let fx;
let admin;
let counter = 0;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));
});

async function makeStudent(overrides = {}) {
  counter += 1;
  return Student.create({
    studentNumber: `Z${counter}`, firstName: `Prenom${counter}`, lastName: `Nom${counter}`,
    email: `z${counter}@test.local`, formation: "Master 2", specialty: "GL", group: "G1", ...overrides,
  });
}

async function makeAssignment({ studentRecord = fx.student, teacherId = fx.teacher._id } = {}) {
  counter += 1;
  const subject = await Subject.create({
    teacher: teacherId, title: `Sujet de test ${counter}`, domain: SUBJECT_DOMAINS[0],
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique.", objectives: "Objectifs.", technologies: ["Python"],
    maxStudents: 1, status: "validated", academicYear: RULES.CURRENT_ACADEMIC_YEAR,
  });
  const application = await Application.create({ student: studentRecord._id, subject: subject._id, status: "accepted" });
  return Assignment.create({
    student: studentRecord._id, subject: subject._id, teacher: teacherId,
    application: application._id, assignedBy: fx.admin._id,
  });
}

// A deposited document, created directly (no file needed to test the table)
const addDocument = (assignment, type) =>
  DocumentFile.create({
    assignment: assignment._id, student: assignment.student, subject: assignment.subject,
    supervisor: assignment.teacher, type, currentVersion: 1,
    versions: [{
      versionNumber: 1, storedFileName: "x.pdf", originalFileName: "x.pdf",
      mimeType: "application/pdf", sizeBytes: 10, sha256: "a".repeat(64), uploadedBy: fx.admin._id,
    }],
  });

const remind = (assignment, session = admin) => session.post(`${BASE}/${assignment._id}/remind`, {});

async function scheduleDefense(assignment) {
  counter += 1;
  const jury = await Teacher.create([1, 2, 3].map((n) => ({
    teacherNumber: `K${counter}${n}`, firstName: `Jury${n}`, lastName: "Test",
    email: `k${counter}${n}@test.local`, department: "Informatique",
  })));
  const room = await Room.create({ name: `Salle ${counter}` });
  const slot = await TimeSlot.create({ label: "Matin", startTime: "08:30", endTime: "09:30" });
  await Defense.create({
    assignment: assignment._id, student: assignment.student, subject: assignment.subject,
    supervisor: assignment.teacher, date: new Date("2027-06-15"), timeSlot: slot._id, room: room._id,
    createdBy: fx.admin._id,
    jury: [
      { teacher: jury[0]._id, role: "president" },
      { teacher: jury[1]._id, role: "member" },
      { teacher: jury[2]._id, role: "member" },
    ],
  });
}

describe("Access control", () => {
  it("refuses visitors, teachers and students", async () => {
    const assignment = await makeAssignment();
    expect((await request(app).get(BASE).set("Origin", ORIGIN)).status).toBe(401);

    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const student = withSession(await loginAs(fx.studentUser.email));
    for (const session of [teacher, student]) {
      expect((await session.get(BASE)).status).toBe(403);
      expect((await remind(assignment, session)).status).toBe(403);
    }
    expect(await Notification.countDocuments({})).toBe(0);
  });
});

describe("The tracking table", () => {
  it("shows every assigned student with the state of the 3 documents and what is missing", async () => {
    const assignment = await makeAssignment();
    await addDocument(assignment, AUTH);

    const res = await admin.get(BASE);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);

    const row = res.body.items[0];
    expect(Object.keys(row).sort()).toEqual([
      "assignmentId", "complete", "documents", "lastActivityAt", "missing",
      "scheduled", "student", "subject", "supervisor",
    ]);
    expect(Object.keys(row.student).sort()).toEqual(["formation", "group", "name", "specialty", "studentNumber"]);
    expect(Object.keys(row.documents)).toEqual([AUTH, THESIS, PLAGIARISM]);
    expect(Object.keys(row.documents[AUTH]).sort()).toEqual(["currentVersion", "id", "present", "updatedAt"]);
    expect(row.documents[AUTH].present).toBe(true);
    expect(row.documents[THESIS]).toMatchObject({ present: false, id: null });
    expect(row).toMatchObject({ missing: [THESIS, PLAGIARISM], complete: false, scheduled: false });
    expect(row.supervisor).toBe("Teacher1 Test");
    expect(row.lastActivityAt).toBeTruthy();
  });

  it("shows only active assignments of the current year", async () => {
    const assignment = await makeAssignment();
    const cancelled = await makeAssignment({ studentRecord: fx.studentWithoutAccount });
    await Assignment.updateOne({ _id: cancelled._id }, { $set: { status: "cancelled" } });
    expect((await admin.get(BASE)).body.items.map((row) => row.assignmentId)).toEqual([String(assignment._id)]);
  });

  it("puts incomplete dossiers first and counts complete and incomplete ones", async () => {
    const complete = await makeAssignment();
    for (const type of [AUTH, THESIS, PLAGIARISM]) await addDocument(complete, type);
    await makeAssignment({ studentRecord: fx.studentWithoutAccount });

    const res = await admin.get(BASE);
    expect(res.body.summary).toEqual({ total: 2, complete: 1, incomplete: 1 });
    expect(res.body.items.map((row) => row.complete)).toEqual([false, true]);
  });

  it("filters by status, by missing document, by teacher and by search", async () => {
    const complete = await makeAssignment();
    for (const type of [AUTH, THESIS, PLAGIARISM]) await addDocument(complete, type);

    const noThesis = await makeAssignment({ studentRecord: fx.studentWithoutAccount });
    await addDocument(noThesis, AUTH);
    await addDocument(noThesis, PLAGIARISM);

    const helene = await makeStudent({ firstName: "Hélène", lastName: "Béchir" });
    await makeAssignment({ studentRecord: helene, teacherId: fx.teacherWithoutAccount._id });

    expect((await admin.get(query({ status: "complete" }))).body.total).toBe(1);
    expect((await admin.get(query({ status: "incomplete" }))).body.total).toBe(2);
    expect((await admin.get(query({ missing: THESIS }))).body.total).toBe(2);
    expect((await admin.get(query({ missing: AUTH }))).body.total).toBe(1);
    expect((await admin.get(query({ teacher: String(fx.teacherWithoutAccount._id) }))).body.total).toBe(1);
    expect((await admin.get(query({ q: "helene" }))).body.total).toBe(1);
    expect((await admin.get(query({ q: "BECHIR" }))).body.total).toBe(1);
    expect((await admin.get(query({ q: "(.*" }))).body.total).toBe(0);
    // the counters do not depend on the status filter
    expect((await admin.get(query({ status: "complete" }))).body.summary.total).toBe(3);
  });

  it("flags a dossier whose defense is scheduled", async () => {
    const assignment = await makeAssignment();
    await scheduleDefense(assignment);
    expect((await admin.get(BASE)).body.items[0].scheduled).toBe(true);
  });

  it("refuses invalid parameters", async () => {
    for (const params of [
      { status: "nope" }, { missing: "defense_report" }, { teacher: "bad" },
      { foo: "1" }, { page: "0" }, { limit: "101" }, { q: "x".repeat(101) },
    ]) {
      expect((await admin.get(query(params))).status).toBe(400);
    }
  });
});

describe("The reminder", () => {
  it("reminds the supervisor while the authorization is missing, not the student", async () => {
    const assignment = await makeAssignment();
    const res = await remind(assignment);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ target: "teacher", count: 1 });

    const [notification] = await Notification.find({ user: fx.teacherUser._id, type: "document_reminder" }).lean();
    expect(notification.message).toContain("autorisation de soutenance");
    expect(notification.reference).toBe(String(assignment._id));
    expect(notification.link).toBe("/enseignant/documents");
    expect(await Notification.countDocuments({ user: fx.studentUser._id })).toBe(0);
  });

  it("then reminds the student of exactly what he still has to deposit", async () => {
    const assignment = await makeAssignment();
    await addDocument(assignment, AUTH);

    const res = await remind(assignment);
    expect(res.body.target).toBe("student");
    const [notification] = await Notification.find({ user: fx.studentUser._id }).lean();
    expect(notification.message).toBe("Il vous reste à déposer : Mémoire final, Rapport de plagiat.");

    await addDocument(assignment, THESIS);
    await Notification.deleteMany({}); // forget the previous reminder
    await remind(assignment);
    const [next] = await Notification.find({ user: fx.studentUser._id }).lean();
    expect(next.message).toBe("Il vous reste à déposer : Rapport de plagiat.");
  });

  it("allows only one reminder per dossier and person every 24 hours", async () => {
    const assignment = await makeAssignment();
    expect((await remind(assignment)).status).toBe(200);
    const again = await remind(assignment);
    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/already sent recently/i);
    expect(await Notification.countDocuments({ type: "document_reminder" })).toBe(1);

    // After the cooldown a new reminder is possible
    await Notification.collection.updateMany(
  {},
  { $set: { createdAt: new Date(Date.now() - 25 * 3600 * 1000) } }
);
    expect((await remind(assignment)).status).toBe(200);
  });

  it("refuses to remind about a complete dossier, or when nobody can be reached", async () => {
    const complete = await makeAssignment();
    for (const type of [AUTH, THESIS, PLAGIARISM]) await addDocument(complete, type);
    expect((await remind(complete)).status).toBe(409);

    // The supervisor has no account
    const orphan = await makeAssignment({
      studentRecord: fx.studentWithoutAccount, teacherId: fx.teacherWithoutAccount._id,
    });
    const res = await remind(orphan);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/no active account/i);
  });

  it("answers 404 for an unknown or inactive assignment and 400 for a malformed id", async () => {
    const assignment = await makeAssignment();
    expect((await admin.post(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa/remind`, {})).status).toBe(404);
    expect((await admin.post(`${BASE}/not-an-id/remind`, {})).status).toBe(400);
    await Assignment.updateOne({ _id: assignment._id }, { $set: { status: "cancelled" } });
    expect((await remind(assignment)).status).toBe(404);
  });

  it("records every reminder in the audit log", async () => {
    const assignment = await makeAssignment();
    await remind(assignment);
    await remind(assignment); // refused: cooldown

    const logs = await AuditLog.find({ action: "dossier.remind" }).lean();
    expect(logs.find((log) => log.outcome === "success").details).toMatchObject({ target: "teacher" });
    expect(logs.find((log) => log.outcome === "failure").details).toMatchObject({ reason: "cooldown" });
    expect(String(logs[0].actor)).toBe(String(fx.admin._id));
  });
});