// =====================================================
// backend/tests/studentAssignment.test.js
// "Mon projet": access control, exact fields, isolation between students.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Subject, Application, Assignment } from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import {
  resetDatabase, createFixtures, createStudentAccount, loginAs, withSession, ORIGIN,
} from "./helpers.js";

const URL = "/api/student/assignment";

let fx;
let student;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  student = withSession(await loginAs(fx.studentUser.email));
});

async function assignStudent(overrides = {}) {
  const subject = await Subject.create({
    teacher: fx.teacher._id, title: "Sujet de test", domain: SUBJECT_DOMAINS[0],
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique.", objectives: "Objectifs.", technologies: ["Python"],
    maxStudents: 1, status: "validated", academicYear: RULES.CURRENT_ACADEMIC_YEAR,
  });
  const application = await Application.create({
    student: fx.student._id, subject: subject._id, status: "accepted",
  });
  return Assignment.create({
    student: fx.student._id, subject: subject._id, teacher: fx.teacher._id,
    application: application._id, assignedBy: fx.admin._id, ...overrides,
  });
}

describe("Mon projet", () => {
  it("refuses visitors, teachers and administrators", async () => {
    expect((await request(app).get(URL).set("Origin", ORIGIN)).status).toBe(401);
    for (const email of [fx.teacherUser.email, fx.admin.email]) {
      const session = withSession(await loginAs(email));
      expect((await session.get(URL)).status).toBe(403);
    }
  });

  it("answers null while the student has no project", async () => {
    const res = await student.get(URL);
    expect(res.status).toBe(200);
    expect(res.body.assignment).toBeNull();
  });

  it("returns the project and the supervisor, with exact fields", async () => {
    await assignStudent({ seat: 1 });
    const res = await student.get(URL);
    const { assignment } = res.body;

    expect(Object.keys(assignment).sort()).toEqual(["assignedAt", "id", "subject", "supervisor"]);
    expect(Object.keys(assignment.subject).sort()).toEqual([
      "constraints", "description", "domain", "id", "objectives",
      "prerequisites", "problem", "technologies", "title",
    ]);
    expect(Object.keys(assignment.supervisor).sort()).toEqual(["department", "email", "name"]);
    expect(assignment.supervisor.email).toBe(fx.teacher.email);
    expect(JSON.stringify(res.body)).not.toMatch(/seat|assignedBy|passwordHash/);
  });

  it("shows another student nothing", async () => {
    await assignStudent();
    const other = withSession(
      await loginAs((await createStudentAccount(fx.studentWithoutAccount)).email)
    );
    expect((await other.get(URL)).body.assignment).toBeNull();
  });

  it("ignores cancelled assignments", async () => {
    await assignStudent({ status: "cancelled" });
    expect((await student.get(URL)).body.assignment).toBeNull();
  });
});