// =====================================================
// backend/tests/applications.test.js
// Student applications: access control, every business rule, the limit
// (including simultaneous requests), withdrawal, ownership, audit.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Subject, Application, Assignment, AuditLog } from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import {
  resetDatabase, createFixtures, createStudentAccount, loginAs, withSession, ORIGIN,
} from "./helpers.js";

const BASE = "/api/student/applications";
const MAX = RULES.MAX_APPLICATIONS_PER_STUDENT;

let fx;
let student;
let counter = 0;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  student = withSession(await loginAs(fx.studentUser.email));
});

// A subject created directly in the database (visible by default)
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

const apply = (subject, body = {}) =>
  student.post(BASE, { subjectId: String(subject._id ?? subject), ...body });

// Gives a student record a definitive assignment on a subject
async function assign(studentRecord, subject) {
  const application = await Application.create({
    student: studentRecord._id, subject: subject._id, status: "accepted",
  });
  return Assignment.create({
    student: studentRecord._id, subject: subject._id, teacher: fx.teacher._id,
    application: application._id, assignedBy: fx.admin._id,
  });
}

describe("Access control", () => {
  it("refuses visitors, teachers and administrators", async () => {
    const subject = await makeSubject();
    const visitor = await request(app).get(BASE).set("Origin", ORIGIN);
    expect(visitor.status).toBe(401);

    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const admin = withSession(await loginAs(fx.admin.email));
    for (const session of [teacher, admin]) {
      expect((await session.get(BASE)).status).toBe(403);
      expect((await session.post(BASE, { subjectId: String(subject._id) })).status).toBe(403);
      expect((await session.post(`${BASE}/${String(subject._id)}/withdraw`)).status).toBe(403);
    }
    expect(await Application.countDocuments({})).toBe(0);
  });
});

describe("Applying", () => {
  it("creates a pending application tied to the logged-in student, with an exact view", async () => {
    const subject = await makeSubject();
    const res = await apply(subject, { motivation: "Je suis très motivé par ce sujet." });
    expect(res.status).toBe(201);

    const { application } = res.body;
    expect(application.status).toBe("pending");
    expect(Object.keys(application).sort()).toEqual([
      "createdAt", "decidedAt", "decisionComment", "id", "motivation", "status", "subject", "updatedAt",
    ]);
    expect(Object.keys(application.subject).sort()).toEqual(["domain", "id", "open", "teacherName", "title"]);
    expect(application.subject.open).toBe(true);

    const stored = await Application.findById(application.id);
    expect(String(stored.student)).toBe(String(fx.student._id)); // from the session
    expect(stored.slot).toBe(1);
  });

  it("works without a motivation", async () => {
    const res = await apply(await makeSubject());
    expect(res.status).toBe(201);
    expect(res.body.application.motivation).toBe("");
  });

  it("refuses forged fields and invalid values", async () => {
    const subject = await makeSubject();
    const bad = [
      { student: String(fx.studentWithoutAccount._id) },
      { status: "accepted" },
      { slot: 1 },
      { motivation: "x".repeat(1501) },
      { motivation: { $ne: null } },
    ];
    for (const extra of bad) expect((await apply(subject, extra)).status).toBe(400);
    expect((await student.post(BASE, { subjectId: "not-an-id" })).status).toBe(400);
    expect((await student.post(BASE, {})).status).toBe(400);
    expect(await Application.countDocuments({})).toBe(0);
  });

  it("answers 404 for every subject that is not visible", async () => {
    for (const status of ["draft", "submitted", "under_review", "to_modify", "refused", "closed"]) {
      expect((await apply(await makeSubject({ status }))).status).toBe(404);
    }
    expect((await apply(await makeSubject({ academicYear: "2025-2026" }))).status).toBe(404);
    expect((await apply("aaaaaaaaaaaaaaaaaaaaaaaa")).status).toBe(404);
    expect(await Application.countDocuments({})).toBe(0);
  });

  it("refuses a student who already has a definitive assignment", async () => {
    await assign(fx.student, await makeSubject());
    const res = await apply(await makeSubject());
    expect(res.status).toBe(409);
    expect(await Application.countDocuments({ status: "pending" })).toBe(0);
  });

  it("refuses a subject with no place left", async () => {
    const subject = await makeSubject({ maxStudents: 1 });
    await assign(fx.studentWithoutAccount, subject); // the only place is taken
    expect((await apply(subject)).status).toBe(409);
  });

  it("accepts an application while places remain", async () => {
    const subject = await makeSubject({ maxStudents: 2 });
    await assign(fx.studentWithoutAccount, subject); // 1 of 2 places taken
    expect((await apply(subject)).status).toBe(201);
  });

  it("refuses a second application to the same subject, whatever its status", async () => {
    const subject = await makeSubject();
    expect((await apply(subject)).status).toBe(201);
    expect((await apply(subject)).status).toBe(409); // pending

    await Application.updateOne({ subject: subject._id }, { $set: { status: "refused" } });
    const afterRefusal = await apply(subject);
    expect(afterRefusal.status).toBe(409);
    expect(afterRefusal.body.message).toMatch(/refused/i);

    await Application.updateOne({ subject: subject._id }, { $set: { status: "accepted" } });
    expect((await apply(subject)).status).toBe(409);
    expect(await Application.countDocuments({})).toBe(1);
  });
});

describe(`Limit of ${MAX} applications at the same time`, () => {
  it("refuses one application too many", async () => {
    const subjects = [];
    for (let i = 0; i <= MAX; i++) subjects.push(await makeSubject());

    for (let i = 0; i < MAX; i++) expect((await apply(subjects[i])).status).toBe(201);
    expect((await apply(subjects[MAX])).status).toBe(409);
    expect(await Application.countDocuments({ student: fx.student._id })).toBe(MAX);
  });

  it("holds the limit when requests arrive at the same time", async () => {
    const subjects = [];
    for (let i = 0; i < MAX + 3; i++) subjects.push(await makeSubject());

    const results = await Promise.all(subjects.map((subject) => apply(subject)));
    const statuses = results.map((res) => res.status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(MAX);
    expect(statuses.filter((status) => status === 409)).toHaveLength(3);
    expect(await Application.countDocuments({ student: fx.student._id })).toBe(MAX);
  });

  it("creates only one application when the same request is sent several times at once", async () => {
    const subject = await makeSubject();
    const results = await Promise.all([apply(subject), apply(subject), apply(subject)]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409]);
    expect(await Application.countDocuments({})).toBe(1);
  });

  it("is guaranteed by the database itself, not only by our code", async () => {
    const [first, second] = [await makeSubject(), await makeSubject()];
    await apply(first); // takes slot 1
    await expect(
      Application.create({ student: fx.student._id, subject: second._id, slot: 1 })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("frees a place when an application is withdrawn", async () => {
    const subjects = [];
    for (let i = 0; i < MAX + 2; i++) subjects.push(await makeSubject());

    const created = [];
    for (let i = 0; i < MAX; i++) created.push((await apply(subjects[i])).body.application);
    expect((await apply(subjects[MAX])).status).toBe(409);

    expect((await student.post(`${BASE}/${created[0].id}/withdraw`)).status).toBe(200);
    expect((await apply(subjects[MAX])).status).toBe(201);
    expect((await apply(subjects[MAX + 1])).status).toBe(409);
  });
});

describe("Withdrawing", () => {
  it("withdraws a pending application, once", async () => {
    const created = (await apply(await makeSubject())).body.application;
    const res = await student.post(`${BASE}/${created.id}/withdraw`);
    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe("withdrawn");
    expect((await Application.findById(created.id)).slot).toBeUndefined();

    expect((await student.post(`${BASE}/${created.id}/withdraw`)).status).toBe(409);
  });

  it("reactivates the same application when the student applies again", async () => {
    const subject = await makeSubject();
    const created = (await apply(subject, { motivation: "Première motivation." })).body.application;
    await student.post(`${BASE}/${created.id}/withdraw`);

    const again = await apply(subject, { motivation: "Nouvelle motivation." });
    expect(again.status).toBe(201);
    expect(again.body.application.id).toBe(created.id);
    expect(again.body.application.status).toBe("pending");
    expect(again.body.application.motivation).toBe("Nouvelle motivation.");
    expect(await Application.countDocuments({})).toBe(1);
  });

  it("refuses to withdraw an accepted or a refused application", async () => {
    const created = (await apply(await makeSubject())).body.application;
    for (const status of ["accepted", "refused"]) {
      await Application.updateOne({ _id: created.id }, { $set: { status } });
      expect((await student.post(`${BASE}/${created.id}/withdraw`)).status).toBe(409);
    }
  });

  it("answers 404 to another student and leaves the application untouched", async () => {
    const created = (await apply(await makeSubject())).body.application;
    const other = withSession(
      await loginAs((await createStudentAccount(fx.studentWithoutAccount)).email)
    );

    expect((await other.post(`${BASE}/${created.id}/withdraw`)).status).toBe(404);
    expect((await Application.findById(created.id)).status).toBe("pending");
    expect((await other.get(BASE)).body.items).toHaveLength(0);
    expect((await student.post(`${BASE}/not-an-id/withdraw`)).status).toBe(400);
  });
});

describe("Listing", () => {
  it("lists my applications with the quota, the decision and the subject state", async () => {
    const [first, second] = [await makeSubject(), await makeSubject()];
    await apply(first, { motivation: "Motivation un." });
    await apply(second, { motivation: "Motivation deux." });

    await Application.updateOne(
      { subject: first._id },
      { $set: { status: "refused", decisionComment: "Profil non adapté." }, $unset: { slot: 1 } }
    );
    await Subject.updateOne({ _id: second._id }, { $set: { status: "closed" } });

    const res = await student.get(BASE);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.quota).toEqual({ used: 1, max: MAX, remaining: MAX - 1 });

    const refused = res.body.items.find((item) => item.status === "refused");
    expect(refused.decisionComment).toBe("Profil non adapté.");
    const pending = res.body.items.find((item) => item.status === "pending");
    expect(pending.subject.open).toBe(false); // the subject was closed
  });
});

describe("Audit trail", () => {
  it("records applications and refusals, never the motivation text", async () => {
    const subject = await makeSubject({ maxStudents: 1 });
    await apply(subject, { motivation: "MOTIVATION-CONFIDENTIELLE-XYZ" });
    await apply(subject); // duplicate: refused

    const full = await makeSubject({ maxStudents: 1 });
    await assign(fx.studentWithoutAccount, full);
    await apply(full); // no place left: refused

    const logs = await AuditLog.find({ action: "application.create" }).lean();
    expect(logs.some((log) => log.outcome === "success")).toBe(true);
    const reasons = logs.filter((log) => log.outcome === "failure").map((log) => log.details?.reason);
    expect(reasons).toEqual(expect.arrayContaining(["existing_pending", "subject_full"]));
    expect(JSON.stringify(logs)).not.toContain("MOTIVATION-CONFIDENTIELLE-XYZ");
  });
});