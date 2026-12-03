// =====================================================
// backend/tests/teacherApplications.test.js
// Teacher review of applications: access control, ownership, listing,
// acceptance (assignment, capacity, one assignment per student),
// simultaneous requests, refusal, supervised students, audit.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Student, Subject, Application, Assignment, AuditLog } from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import {
  resetDatabase, createFixtures, createTeacherAccount, loginAs, withSession, ORIGIN,
} from "./helpers.js";

const BASE = "/api/teacher/applications";
const ASSIGNMENTS = "/api/teacher/assignments";

let fx;
let teacher;
let counter = 0;
let slotCounters = new Map();

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  teacher = withSession(await loginAs(fx.teacherUser.email));
  slotCounters = new Map();
});

// A student record without account (for extra applicants)
async function makeStudent() {
  counter += 1;
  return Student.create({
    studentNumber: `X${counter}`, firstName: `Extra${counter}`, lastName: "Student",
    email: `extra${counter}@test.local`, formation: "Master 2", specialty: "GL", group: "G1",
  });
}

// A validated subject of the first teacher (unless overridden)
async function makeSubject(overrides = {}) {
  counter += 1;
  return Subject.create({
    teacher: fx.teacher._id,
    title: `Sujet de test numéro ${counter}`,
    domain: SUBJECT_DOMAINS[0],
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique du sujet.",
    objectives: "Objectifs du sujet.",
    technologies: ["Python"],
    maxStudents: 1,
    status: "validated",
    academicYear: RULES.CURRENT_ACADEMIC_YEAR,
    ...overrides,
  });
}

// A pending application (takes the student's next quota slot)
async function makeApplication(studentRecord, subject, overrides = {}) {
  const key = String(studentRecord._id);
  const slot = (slotCounters.get(key) ?? 0) + 1;
  slotCounters.set(key, slot);
  return Application.create({
    student: studentRecord._id, subject: subject._id,
    motivation: "Motivation de test.", slot, ...overrides,
  });
}

const accept = (application, body = {}, session = teacher) =>
  session.post(`${BASE}/${String(application._id ?? application)}/accept`, body);
const refuse = (application, body = {}, session = teacher) =>
  session.post(`${BASE}/${String(application._id ?? application)}/refuse`, body);

async function secondTeacherSession() {
  const user = await createTeacherAccount(fx.teacherWithoutAccount);
  return withSession(await loginAs(user.email));
}

describe("Access control", () => {
  it("refuses visitors, students and administrators on every route", async () => {
    const application = await makeApplication(fx.student, await makeSubject());
    const visitor = await request(app).get(BASE).set("Origin", ORIGIN);
    expect(visitor.status).toBe(401);

    const student = withSession(await loginAs(fx.studentUser.email));
    const admin = withSession(await loginAs(fx.admin.email));
    for (const session of [student, admin]) {
      expect((await session.get(BASE)).status).toBe(403);
      expect((await accept(application, {}, session)).status).toBe(403);
      expect((await refuse(application, {}, session)).status).toBe(403);
      expect((await session.get(ASSIGNMENTS)).status).toBe(403);
    }
    expect((await Application.findById(application._id)).status).toBe("pending");
  });
});

describe("Listing", () => {
  it("shows only applications to the teacher's own subjects, with exact fields", async () => {
    const mine = await makeSubject();
    const theirs = await makeSubject({ teacher: fx.teacherWithoutAccount._id });
    await makeApplication(fx.student, mine);
    await makeApplication(fx.studentWithoutAccount, theirs);

    const res = await teacher.get(BASE);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);

    const item = res.body.items[0];
    expect(Object.keys(item).sort()).toEqual([
      "createdAt", "decidedAt", "decisionComment", "id", "motivation", "status", "student", "subject",
    ]);
    expect(Object.keys(item.student).sort()).toEqual([
      "email", "formation", "group", "name", "specialty", "studentNumber",
    ]);
    expect(Object.keys(item.subject).sort()).toEqual(["id", "title"]);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);

    expect(res.body.counts).toEqual({ pending: 1, accepted: 0, refused: 0, withdrawn: 0, all: 1 });
    expect(res.body.subjects).toHaveLength(1);
    expect(res.body.subjects[0]).toEqual({
      id: String(mine._id), title: mine.title, status: "validated",
      maxStudents: 1, placesLeft: 1, pendingCount: 1,
    });
  });

  it("filters by subject and by status", async () => {
    const first = await makeSubject();
    const second = await makeSubject();
    await makeApplication(fx.student, first);
    await makeApplication(fx.studentWithoutAccount, second, { status: "refused" });

    expect((await teacher.get(`${BASE}?subject=${first._id}`)).body.total).toBe(1);
    expect((await teacher.get(`${BASE}?status=refused`)).body.total).toBe(1);
    expect((await teacher.get(`${BASE}?status=accepted`)).body.total).toBe(0);
    // counts do not depend on the status filter
    expect((await teacher.get(`${BASE}?status=accepted`)).body.counts.all).toBe(2);
  });

  it("answers 404 when filtering on somebody else's subject, 400 on bad filters", async () => {
    const theirs = await makeSubject({ teacher: fx.teacherWithoutAccount._id });
    expect((await teacher.get(`${BASE}?subject=${theirs._id}`)).status).toBe(404);

    for (const query of ["status=nope", "subject=not-an-id", "foo=1", "page=0", "limit=101"]) {
      expect((await teacher.get(`${BASE}?${query}`)).status).toBe(400);
    }
  });
});

describe("Accepting an application", () => {
  it("creates the assignment, marks the application accepted and records who decided", async () => {
    const subject = await makeSubject();
    const application = await makeApplication(fx.student, subject);

    const res = await accept(application, { comment: "Bienvenue dans le projet." });
    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe("accepted");
    expect(res.body.application.decisionComment).toBe("Bienvenue dans le projet.");

    const assignment = await Assignment.findOne({ application: application._id });
    expect(assignment.seat).toBe(1);
    expect(assignment.status).toBe("active");
    expect(String(assignment.student)).toBe(String(fx.student._id));
    expect(String(assignment.teacher)).toBe(String(fx.teacher._id));
    expect(String(assignment.assignedBy)).toBe(String(fx.teacherUser._id));

    const stored = await Application.findById(application._id);
    expect(String(stored.decidedBy)).toBe(String(fx.teacherUser._id));
    expect(stored.decidedAt).toBeTruthy();
  });

  it("withdraws the student's other pending applications, and only his", async () => {
    const [a, b, c] = [await makeSubject(), await makeSubject(), await makeSubject()];
    const accepted = await makeApplication(fx.student, a);
    const other = await makeApplication(fx.student, b);
    const sameSubjectOtherStudent = await makeApplication(fx.studentWithoutAccount, b);
    const alreadyRefused = await makeApplication(fx.student, c, { status: "refused" });

    expect((await accept(accepted)).status).toBe(200);

    const withdrawn = await Application.findById(other._id);
    expect(withdrawn.status).toBe("withdrawn");
    expect(withdrawn.slot).toBeUndefined();
    expect(withdrawn.decisionComment).toMatch(/automatiquement/);

    expect((await Application.findById(sameSubjectOtherStudent._id)).status).toBe("pending");
    expect((await Application.findById(alreadyRefused._id)).status).toBe("refused");
  });

  it("refuses to exceed the capacity of the subject", async () => {
    const subject = await makeSubject({ maxStudents: 1 });
    const first = await makeApplication(fx.student, subject);
    const second = await makeApplication(fx.studentWithoutAccount, subject);

    expect((await accept(first)).status).toBe(200);
    const res = await accept(second);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/no place left/i);
    expect((await Application.findById(second._id)).status).toBe("pending");
    expect(await Assignment.countDocuments({ subject: subject._id })).toBe(1);

    // The teacher can still refuse the others
    expect((await refuse(second)).status).toBe(200);
  });

  it("fills several seats when the subject has several places", async () => {
    const subject = await makeSubject({ maxStudents: 2 });
    const extra = await makeStudent();
    const apps = [
      await makeApplication(fx.student, subject),
      await makeApplication(fx.studentWithoutAccount, subject),
      await makeApplication(extra, subject),
    ];

    expect((await accept(apps[0])).status).toBe(200);
    expect((await accept(apps[1])).status).toBe(200);
    expect((await accept(apps[2])).status).toBe(409);

    const seats = (await Assignment.find({ subject: subject._id })).map((a) => a.seat).sort();
    expect(seats).toEqual([1, 2]);
  });

  it("refuses a student who already has a definitive assignment elsewhere", async () => {
    const first = await makeSubject();
    const second = await makeSubject();
    await accept(await makeApplication(fx.student, first));

    // A second pending application for the same student (created by force)
    const forced = await Application.create({ student: fx.student._id, subject: second._id });
    const res = await accept(forced);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already has a definitive assignment/i);
    expect((await Application.findById(forced._id)).status).toBe("pending");
    expect(await Assignment.countDocuments({ student: fx.student._id })).toBe(1);
  });

  it("refuses an application that is not pending", async () => {
    const subject = await makeSubject({ maxStudents: 3 });
    for (const status of ["accepted", "refused", "withdrawn"]) {
      const application = await makeApplication(await makeStudent(), subject, { status });
      expect((await accept(application)).status).toBe(409);
    }
    expect(await Assignment.countDocuments({})).toBe(0);
  });

  it("refuses to accept on a subject that is closed, but allows refusing", async () => {
    const subject = await makeSubject({ status: "closed" });
    const application = await makeApplication(fx.student, subject);
    expect((await accept(application)).status).toBe(409);
    expect(await Assignment.countDocuments({})).toBe(0);
    expect((await refuse(application)).status).toBe(200);
  });

  it("answers 404 to another teacher and changes nothing", async () => {
    const application = await makeApplication(fx.student, await makeSubject());
    const other = await secondTeacherSession();

    expect((await accept(application, {}, other)).status).toBe(404);
    expect((await refuse(application, {}, other)).status).toBe(404);
    expect((await other.get(BASE)).body.items).toHaveLength(0);
    expect((await Application.findById(application._id)).status).toBe("pending");
    expect(await Assignment.countDocuments({})).toBe(0);
  });

  it("refuses forged fields, long comments and bad identifiers", async () => {
    const application = await makeApplication(fx.student, await makeSubject());
    expect((await accept(application, { status: "accepted" })).status).toBe(400);
    expect((await accept(application, { student: String(fx.studentWithoutAccount._id) })).status).toBe(400);
    expect((await accept(application, { comment: "x".repeat(1001) })).status).toBe(400);
    expect((await teacher.post(`${BASE}/not-an-id/accept`, {})).status).toBe(400);
    expect((await accept("aaaaaaaaaaaaaaaaaaaaaaaa")).status).toBe(404);
    expect(await Assignment.countDocuments({})).toBe(0);
  });

  it("lets only one of two simultaneous acceptances win on a one-place subject", async () => {
    const subject = await makeSubject({ maxStudents: 1 });
    const first = await makeApplication(fx.student, subject);
    const second = await makeApplication(fx.studentWithoutAccount, subject);

    const results = await Promise.all([accept(first), accept(second)]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await Assignment.countDocuments({ subject: subject._id })).toBe(1);
    expect(await Application.countDocuments({ subject: subject._id, status: "accepted" })).toBe(1);
  });

  it("creates a single assignment when the same acceptance is sent twice at once", async () => {
    const subject = await makeSubject({ maxStudents: 2 });
    const application = await makeApplication(fx.student, subject);

    const results = await Promise.all([accept(application), accept(application)]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await Assignment.countDocuments({ application: application._id })).toBe(1);
  });

  it("undoes the assignment when the student withdraws before the acceptance is saved", async () => {
    // Simulated: the application is withdrawn right after the check, before the update
    const subject = await makeSubject();
    const application = await makeApplication(fx.student, subject);
    await Application.updateOne({ _id: application._id }, { $set: { status: "withdrawn" } });

    expect((await accept(application)).status).toBe(409);
    expect(await Assignment.countDocuments({})).toBe(0);
  });
});

describe("Refusing an application", () => {
  it("refuses, frees the student's quota place and shows the reason to the student", async () => {
    const subject = await makeSubject();
    const application = await makeApplication(fx.student, subject);

    const res = await refuse(application, { comment: "Profil non adapté à ce sujet." });
    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe("refused");

    const stored = await Application.findById(application._id);
    expect(stored.slot).toBeUndefined();
    expect(String(stored.decidedBy)).toBe(String(fx.teacherUser._id));

    const student = withSession(await loginAs(fx.studentUser.email));
    const mine = await student.get("/api/student/applications");
    expect(mine.body.items[0].status).toBe("refused");
    expect(mine.body.items[0].decisionComment).toBe("Profil non adapté à ce sujet.");
    expect(mine.body.quota.used).toBe(0);
  });

  it("refuses an application that is no longer pending", async () => {
    const subject = await makeSubject();
    const application = await makeApplication(fx.student, subject);
    expect((await refuse(application)).status).toBe(200);
    expect((await refuse(application)).status).toBe(409);
    expect((await accept(application)).status).toBe(409);
  });
});

describe("Supervised students", () => {
  it("lists the students assigned to the teacher's subjects", async () => {
    const subject = await makeSubject();
    const other = await makeSubject();
    await accept(await makeApplication(fx.student, subject));

    const res = await teacher.get(ASSIGNMENTS);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    const item = res.body.items[0];
    expect(Object.keys(item).sort()).toEqual(["assignedAt", "id", "student", "subject"]);
    expect(item.student.studentNumber).toBe(fx.student.studentNumber);
    expect(item.subject.title).toBe(subject.title);

    expect((await teacher.get(`${ASSIGNMENTS}?subject=${subject._id}`)).body.items).toHaveLength(1);
    expect((await teacher.get(`${ASSIGNMENTS}?subject=${other._id}`)).body.items).toHaveLength(0);
    expect((await teacher.get(`${ASSIGNMENTS}?subject=bad`)).status).toBe(400);
  });

  it("shows nothing to another teacher, and the acceptance to the student", async () => {
    await accept(await makeApplication(fx.student, await makeSubject()));

    const other = await secondTeacherSession();
    expect((await other.get(ASSIGNMENTS)).body.items).toHaveLength(0);

    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await student.get("/api/student/applications")).body.items[0].status).toBe("accepted");
  });
});

describe("Audit trail", () => {
  it("records acceptances and refused attempts", async () => {
    const subject = await makeSubject({ maxStudents: 1 });
    const first = await makeApplication(fx.student, subject);
    const second = await makeApplication(fx.studentWithoutAccount, subject);
    await accept(first);
    await accept(second); // no place left
    await refuse(second);

    const logs = await AuditLog.find({}).lean();
    const has = (action, outcome, reason) =>
      logs.some((log) =>
        log.action === action && log.outcome === outcome && (!reason || log.details?.reason === reason));

    expect(has("assignment.create", "success")).toBe(true);
    expect(has("application.accept", "success")).toBe(true);
    expect(has("application.accept", "failure", "subject_full")).toBe(true);
    expect(has("application.refuse", "success")).toBe(true);

    const acceptance = logs.find((log) => log.action === "application.accept" && log.outcome === "success");
    expect(String(acceptance.actor)).toBe(String(fx.teacherUser._id));
    expect(acceptance.actorRole).toBe("teacher");
  });
});








