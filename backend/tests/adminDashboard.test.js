// =====================================================
// backend/tests/adminDashboard.test.js
// The dashboard indicators and the pending actions, checked on data
// whose numbers are known.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import {
  Student, Subject, Application, Assignment, Defense, DocumentFile, User,
} from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

const URL = "/api/admin/dashboard";
const TYPES = ["defense_authorization", "final_thesis", "plagiarism_report"];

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

async function makeStudent() {
  counter += 1;
  return Student.create({
    studentNumber: `D${counter}`, firstName: `Prenom${counter}`, lastName: `Nom${counter}`,
    email: `d${counter}@test.local`, formation: "Master 2", specialty: "GL", group: "G1",
  });
}

const makeSubject = (status, overrides = {}) => {
  counter += 1;
  return Subject.create({
    teacher: fx.teacher._id, title: `Sujet ${counter} ${status}`, domain: SUBJECT_DOMAINS[0],
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique.", objectives: "Objectifs.", technologies: ["Python"],
    maxStudents: 3, status, academicYear: RULES.CURRENT_ACADEMIC_YEAR, ...overrides,
  });
};

async function assign(studentRecord, subject, { withDocuments = true } = {}) {
  const application = await Application.create({ student: studentRecord._id, subject: subject._id, status: "accepted" });
  const assignment = await Assignment.create({
    student: studentRecord._id, subject: subject._id, teacher: fx.teacher._id,
    application: application._id, assignedBy: fx.admin._id,
  });
  if (withDocuments) {
    for (const type of TYPES) {
      await DocumentFile.create({
        assignment: assignment._id, student: studentRecord._id, subject: subject._id,
        supervisor: fx.teacher._id, type, currentVersion: 1,
        versions: [{
          versionNumber: 1, storedFileName: "x.pdf", originalFileName: "x.pdf",
          mimeType: "application/pdf", sizeBytes: 10, sha256: "a".repeat(64), uploadedBy: fx.admin._id,
        }],
      });
    }
  }
  return assignment;
}

const makeDefense = (assignment, overrides = {}) => {
  const id = () => new mongoose.Types.ObjectId();
  const now = new Date();
  return Defense.create({
    assignment: assignment._id, student: assignment.student, subject: assignment.subject,
    supervisor: assignment.teacher, timeSlot: id(), room: id(), createdBy: fx.admin._id,
    date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
    jury: [
      { teacher: id(), role: "president" }, { teacher: id(), role: "member" }, { teacher: id(), role: "member" },
    ],
    ...overrides,
  });
};

// A world whose numbers are known
async function buildWorld() {
  const [s3, s4] = [await makeStudent(), await makeStudent()];      // 4 students in total
  const [draft, submitted, review, validatedA, validatedB, refused, closed] = [
    await makeSubject("draft"), await makeSubject("submitted"), await makeSubject("under_review"),
    await makeSubject("validated"), await makeSubject("validated"),
    await makeSubject("refused"), await makeSubject("closed"),
  ];
  const first = await assign(fx.student, validatedA);                                       // complete dossier
  const second = await assign(fx.studentWithoutAccount, validatedB, { withDocuments: false }); // incomplete
  await Application.create({ student: s3._id, subject: validatedA._id, status: "pending" });
  await Application.create({ student: s4._id, subject: validatedB._id, status: "refused" });
  await Application.create({ student: s3._id, subject: validatedB._id, status: "withdrawn" });
  return { first, second, draft, submitted, review, refused, closed };
}

describe("Access control", () => {
  it("refuses visitors, teachers and students", async () => {
    expect((await request(app).get(URL).set("Origin", ORIGIN)).status).toBe(401);
    for (const email of [fx.teacherUser.email, fx.studentUser.email]) {
      const session = withSession(await loginAs(email));
      expect((await session.get(URL)).status).toBe(403);
    }
  });
});

describe("Indicators", () => {
  it("returns zeros, never an error, on an empty platform", async () => {
    const res = await admin.get(URL);
    expect(res.status).toBe(200);
    expect(res.body.students).toEqual({ total: 2, assigned: 0, pending: 0, unassigned: 2 });
    expect(res.body.teachers).toEqual({ total: 2 });
    expect(res.body.subjects).toEqual({ proposed: 0, validated: 0, refused: 0, published: 0, awaitingReview: 0 });
    expect(res.body.applications.total).toBe(0);
    expect(res.body.projects).toEqual({ inProgress: 0, finished: 0 });
    expect(res.body.dossiers).toEqual({ total: 0, complete: 0, incomplete: 0 });
    expect(res.body.defenses).toEqual({ scheduled: 0, completed: 0, reportDeposited: 0, realised: 0, cancelled: 0, archived: 0 });
    expect(res.body.pendingActions).toEqual([]);
    expect(res.body.academicYear).toBe(RULES.CURRENT_ACADEMIC_YEAR);
  });

  it("counts students, teachers, subjects and applications", async () => {
    await buildWorld();
    const { body } = await admin.get(URL);

    expect(body.students).toEqual({ total: 4, assigned: 2, pending: 1, unassigned: 1 });
    expect(body.teachers.total).toBe(2);
    // 7 subjects: draft, submitted, under_review, 2 validated, refused, closed
    expect(body.subjects).toEqual({ proposed: 6, validated: 3, refused: 1, published: 2, awaitingReview: 2 });
    expect(body.applications).toMatchObject({ total: 5, accepted: 2, pending: 1, refused: 1, withdrawn: 1 });
  });

  it("counts projects in progress and complete / incomplete dossiers", async () => {
    await buildWorld();
    const { body } = await admin.get(URL);
    expect(body.projects).toEqual({ inProgress: 2, finished: 0 });
    expect(body.dossiers).toEqual({ total: 2, complete: 1, incomplete: 1 });
  });

  it("ignores the subjects and applications of other academic years", async () => {
    await makeSubject("validated", { academicYear: "2025-2026" });
    const { body } = await admin.get(URL);
    expect(body.subjects.validated).toBe(0);
  });

  it("follows a defense from scheduled to realised, report deposited and archived", async () => {
    const { first } = await buildWorld();
    const defense = await makeDefense(first);
    let body = (await admin.get(URL)).body;
    expect(body.defenses).toMatchObject({ scheduled: 1, completed: 0, realised: 0, archived: 0 });
    expect(body.reports.deposited).toBe(0);

    await Defense.updateOne({ _id: defense._id }, { $set: { status: "completed" } });
    body = (await admin.get(URL)).body;
    expect(body.defenses).toMatchObject({ scheduled: 0, completed: 1, realised: 1 });

    await Defense.updateOne({ _id: defense._id }, { $set: { status: "report_deposited" } });
    body = (await admin.get(URL)).body;
    expect(body.defenses).toMatchObject({ completed: 0, reportDeposited: 1, realised: 1, archived: 0 });
    expect(body.reports.deposited).toBe(1);
    expect(body.projects).toEqual({ inProgress: 1, finished: 1 }); // that project is finished

    await Defense.updateOne({ _id: defense._id }, { $set: { archivedAt: new Date() } });
    expect((await admin.get(URL)).body.defenses.archived).toBe(1);
  });

  it("does not count a cancelled defense as scheduled", async () => {
    const { first } = await buildWorld();
    await makeDefense(first, { status: "cancelled", active: false });
    const { body } = await admin.get(URL);
    expect(body.defenses).toMatchObject({ scheduled: 0, cancelled: 1 });
  });
});

describe("Pending administrative actions", () => {
  const keys = (body) => body.pendingActions.map((action) => action.key);
  const countOf = (body, key) => body.pendingActions.find((action) => action.key === key)?.count;

  it("lists what needs the administrator, in a fixed order, with counts", async () => {
    const { first } = await buildWorld();
    await makeDefense(first); // scheduled today: its date has arrived

    const { body } = await admin.get(URL);
    expect(keys(body)).toEqual(["subjects_to_review", "defenses_due"]);
    expect(countOf(body, "subjects_to_review")).toBe(2);
    expect(countOf(body, "defenses_due")).toBe(1);
  });

  it("proposes the complete dossiers that can be scheduled", async () => {
    await buildWorld(); // one complete dossier, no defense yet
    const { body } = await admin.get(URL);
    expect(countOf(body, "dossiers_ready")).toBe(1);
  });

  it("asks for the report once the defense is completed, then for the archiving", async () => {
    const { first } = await buildWorld();
    const defense = await makeDefense(first);

    await Defense.updateOne({ _id: defense._id }, { $set: { status: "completed" } });
    let body = (await admin.get(URL)).body;
    expect(countOf(body, "reports_missing")).toBe(1);
    expect(countOf(body, "defenses_due")).toBeUndefined();

    await Defense.updateOne({ _id: defense._id }, { $set: { status: "report_deposited" } });
    body = (await admin.get(URL)).body;
    expect(countOf(body, "reports_missing")).toBeUndefined();
    expect(countOf(body, "dossiers_to_archive")).toBe(1);

    await Defense.updateOne({ _id: defense._id }, { $set: { archivedAt: new Date() } });
    expect(keys((await admin.get(URL)).body)).not.toContain("dossiers_to_archive");
  });

  it("does not ask to mark a defense whose date has not arrived", async () => {
    const { first } = await buildWorld();
    const future = new Date();
    future.setUTCDate(future.getUTCDate() + 20);
    await makeDefense(first, { date: new Date(Date.UTC(future.getUTCFullYear(), future.getUTCMonth(), future.getUTCDate())) });
    expect(keys((await admin.get(URL)).body)).not.toContain("defenses_due");
  });

  it("counts the accounts waiting for activation", async () => {
    await User.updateOne({ _id: fx.studentUser._id }, { $set: { status: "pending" } });
    const { body } = await admin.get(URL);
    expect(countOf(body, "accounts_pending")).toBe(1);
  });
});