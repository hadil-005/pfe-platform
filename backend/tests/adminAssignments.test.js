// =====================================================
// backend/tests/adminAssignments.test.js
// Administrator's assignment views: access control, student report (status,
// filters, search), subjects overview, consistency check, Excel and PDF export.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import ExcelJS from "exceljs";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Student, Subject, Application, Assignment, AuditLog } from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

const BASE = "/api/admin/assignments";
const query = (params) => `${BASE}?${new URLSearchParams(params)}`;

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

// Lets supertest keep a binary answer (Excel, PDF) as a Buffer
const binary = (res, callback) => {
  res.setEncoding("binary");
  res.data = "";
  res.on("data", (chunk) => { res.data += chunk; });
  res.on("end", () => callback(null, Buffer.from(res.data, "binary")));
};
const download = (session, params) =>
  session.get(`${BASE}/export?${new URLSearchParams(params)}`).buffer(true).parse(binary);

async function makeStudent(overrides = {}) {
  counter += 1;
  return Student.create({
    studentNumber: `Y${counter}`, firstName: `Prenom${counter}`, lastName: `Nom${counter}`,
    email: `y${counter}@test.local`, formation: "Master 2", specialty: "GL", group: "G1",
    ...overrides,
  });
}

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

// An application + an active assignment (consistent by default)
async function assign(studentRecord, subject, { teacherId, applicationStatus = "accepted", ...overrides } = {}) {
  const application = await Application.create({
    student: studentRecord._id, subject: subject._id, status: applicationStatus,
  });
  const assignment = await Assignment.create({
    student: studentRecord._id, subject: subject._id, teacher: teacherId ?? subject.teacher,
    application: application._id, assignedBy: fx.admin._id, ...overrides,
  });
  return { application, assignment };
}

describe("Access control", () => {
  it("refuses visitors, teachers and students on every route", async () => {
    const urls = [BASE, `${BASE}/subjects`, `${BASE}/consistency`, `${BASE}/export?format=pdf`];
    for (const url of urls) {
      expect((await request(app).get(url).set("Origin", ORIGIN)).status).toBe(401);
    }
    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const student = withSession(await loginAs(fx.studentUser.email));
    for (const session of [teacher, student]) {
      for (const url of urls) expect((await session.get(url)).status).toBe(403);
    }
  });
});

describe("Student report", () => {
  it("shows every student with a status, the subject and the supervisor", async () => {
    const subject = await makeSubject();
    await assign(fx.student, subject); // assigned
    await Application.create({
      student: fx.studentWithoutAccount._id, subject: (await makeSubject())._id,
    }); // pending
    const lonely = await makeStudent(); // unassigned

    const res = await admin.get(BASE);
    expect(res.status).toBe(200);
    expect(res.body.summary).toEqual({ total: 3, assigned: 1, pending: 1, unassigned: 1 });

    const row = (id) => res.body.items.find((item) => item.id === String(id));
    expect(row(fx.student._id)).toMatchObject({
      status: "assigned", subject: subject.title, supervisor: "Teacher1 Test",
    });
    expect(row(fx.studentWithoutAccount._id).status).toBe("pending");
    expect(row(lonely._id)).toMatchObject({ status: "unassigned", subject: null, supervisor: null });

    expect(Object.keys(res.body.items[0]).sort()).toEqual([
      "assignedAt", "email", "formation", "group", "id", "name", "specialty",
      "status", "studentNumber", "subject", "supervisor",
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|teacherId/);
  });

  it("offers the values of the filter lists", async () => {
    await makeStudent({ formation: "Licence 3", specialty: "SI", group: "G9" });
    const { options } = (await admin.get(BASE)).body;
    expect(options.formations).toEqual(["Licence 3", "Master 2"]);
    expect(options.specialties).toEqual(["GL", "SI"]);
    expect(options.groups).toEqual(["G1", "G9"]);
    expect(options.teachers.map((teacher) => teacher.name)).toEqual(["Teacher1 Test", "Teacher2 Test"]);
  });

  it("filters by formation, specialty, group, status and teacher", async () => {
    const other = await makeStudent({ formation: "Licence 3", specialty: "SI", group: "G9" });
    await assign(fx.student, await makeSubject());
    await assign(other, await makeSubject({ teacher: fx.teacherWithoutAccount._id }));

    expect((await admin.get(query({ formation: "Licence 3" }))).body.total).toBe(1);
    expect((await admin.get(query({ specialty: "GL" }))).body.total).toBe(2);
    expect((await admin.get(query({ group: "G9" }))).body.total).toBe(1);
    expect((await admin.get(query({ status: "assigned" }))).body.total).toBe(2);
    expect((await admin.get(query({ status: "unassigned" }))).body.total).toBe(1);

    const byTeacher = await admin.get(query({ teacher: String(fx.teacherWithoutAccount._id) }));
    expect(byTeacher.body.items.map((item) => item.id)).toEqual([String(other._id)]);
  });

  it("keeps the counters independent from the status filter", async () => {
    await assign(fx.student, await makeSubject());
    const res = await admin.get(query({ status: "assigned" }));
    expect(res.body.total).toBe(1);
    expect(res.body.summary).toMatchObject({ total: 2, assigned: 1, unassigned: 1 });
  });

  it("searches names, numbers, e-mails and subjects without caring for accents", async () => {
    const student = await makeStudent({ firstName: "Hélène", lastName: "Béchir" });
    await assign(student, await makeSubject({ title: "Étude des réseaux neuronaux" }));

    expect((await admin.get(query({ q: "helene" }))).body.total).toBe(1);
    expect((await admin.get(query({ q: "BECHIR" }))).body.total).toBe(1);
    expect((await admin.get(query({ q: student.studentNumber }))).body.total).toBe(1);
    expect((await admin.get(query({ q: student.email }))).body.total).toBe(1);
    expect((await admin.get(query({ q: "reseaux neuronaux" }))).body.total).toBe(1);
    expect((await admin.get(query({ q: "Teacher1" }))).body.total).toBe(1); // the supervisor
    expect((await admin.get(query({ q: "introuvable" }))).body.total).toBe(0);
  });

  it("treats special characters in the search as plain text", async () => {
    for (const q of ["(.*", ".*", "[a-z]+", "\\", "$ne"]) {
      const res = await admin.get(query({ q }));
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(0);
    }
  });

  it("ignores cancelled assignments and those of another year", async () => {
    await assign(fx.student, await makeSubject(), { status: "cancelled" });
    await assign(fx.studentWithoutAccount, await makeSubject(), { academicYear: "2025-2026" });
    const res = await admin.get(BASE);
    expect(res.body.summary.assigned).toBe(0);
  });

  it("paginates", async () => {
    for (let i = 0; i < 5; i++) await makeStudent();
    const first = await admin.get(query({ limit: "3", page: "1" }));
    expect(first.body).toMatchObject({ total: 7, pages: 3 });
    expect(first.body.items).toHaveLength(3);
    expect((await admin.get(query({ limit: "3", page: "3" }))).body.items).toHaveLength(1);
  });

  it("refuses invalid or unknown parameters", async () => {
    for (const params of [
      { status: "nope" }, { teacher: "bad" }, { formation: "" }, { foo: "1" },
      { page: "0" }, { limit: "101" }, { q: "x".repeat(101) },
    ]) {
      expect((await admin.get(query(params))).status).toBe(400);
    }
    expect((await admin.get(`${BASE}?teacher[$ne]=x`)).status).toBe(400);
  });
});

describe("Subjects overview", () => {
  it("lists only published subjects", async () => {
    for (const status of ["draft", "submitted", "under_review", "to_modify", "refused"]) {
      await makeSubject({ status, title: `Caché ${status}` });
    }
    await makeSubject({ title: "Visible validé" });
    await makeSubject({ status: "closed", title: "Visible clôturé" });

    const res = await admin.get(`${BASE}/subjects`);
    expect(res.status).toBe(200);
    expect(res.body.items.map((item) => item.title).sort()).toEqual(["Visible clôturé", "Visible validé"]);
  });

  it("shows students, applications, places and the three alerts", async () => {
    const noApplication = await makeSubject({ title: "A sans candidature" });
    const noAssignment = await makeSubject({ title: "B avec candidatures" });
    const full = await makeSubject({ title: "C complet", maxStudents: 1 });

    await Application.create({ student: fx.student._id, subject: noAssignment._id });
    await Application.create({ student: fx.studentWithoutAccount._id, subject: noAssignment._id, status: "refused" });
    await assign(await makeStudent(), full);

    const res = await admin.get(`${BASE}/subjects`);
    expect(res.body.summary).toEqual({ published: 3, noApplications: 1, noAssignment: 2, full: 1 });

    const byTitle = (title) => res.body.items.find((item) => item.title === title);
    expect(byTitle("B avec candidatures").applications).toEqual({
      pending: 1, accepted: 0, refused: 1, withdrawn: 0, total: 2,
    });
    expect(byTitle("C complet")).toMatchObject({ placesLeft: 0, teacherName: "Teacher1 Test" });
    expect(byTitle("C complet").students).toHaveLength(1);
    expect(byTitle("A sans candidature").students).toEqual([]);

    const titles = async (params) =>
      (await admin.get(`${BASE}/subjects?${new URLSearchParams(params)}`)).body.items.map((item) => item.title);
    expect(await titles({ flag: "no_applications" })).toEqual([noApplication.title]);
    expect(await titles({ flag: "no_assignment" })).toEqual(["A sans candidature", "B avec candidatures"]);
    expect(await titles({ flag: "full" })).toEqual(["C complet"]);
  });

  it("filters by teacher and by search text, and refuses bad filters", async () => {
    await makeSubject({ title: "Sujet de Karim" });
    await makeSubject({ title: "Sujet de Samira", teacher: fx.teacherWithoutAccount._id });

    const byTeacher = await admin.get(`${BASE}/subjects?teacher=${fx.teacherWithoutAccount._id}`);
    expect(byTeacher.body.items.map((item) => item.title)).toEqual(["Sujet de Samira"]);
    expect((await admin.get(`${BASE}/subjects?q=karim`)).body.total).toBe(1);

    for (const params of ["flag=nope", "teacher=bad", "foo=1", "limit=101"]) {
      expect((await admin.get(`${BASE}/subjects?${params}`)).status).toBe(400);
    }
  });
});

describe("Consistency check", () => {
  const run = async () => (await admin.get(`${BASE}/consistency`)).body;
  const types = (body) => body.issues.map((issue) => issue.type);

  it("finds nothing wrong on consistent data", async () => {
    await assign(fx.student, await makeSubject());
    const body = await run();
    expect(body.issues).toEqual([]);
    expect(body.summary).toEqual({ assignmentsChecked: 1, errors: 0, warnings: 0 });
  });

  it("detects an assignment whose application is not accepted", async () => {
    await assign(fx.student, await makeSubject(), { applicationStatus: "pending" });
    const body = await run();
    expect(types(body)).toEqual(["application_not_accepted"]);
    expect(body.issues[0]).toMatchObject({ severity: "error", studentNumber: fx.student.studentNumber });
  });

  it("detects an application that belongs to another student", async () => {
    const subject = await makeSubject();
    const application = await Application.create({
      student: fx.studentWithoutAccount._id, subject: subject._id, status: "accepted",
    });
    await Assignment.create({
      student: fx.student._id, subject: subject._id, teacher: fx.teacher._id,
      application: application._id, assignedBy: fx.admin._id,
    });
    expect(types(await run())).toEqual(["application_mismatch"]);
  });

  it("detects an accepted application without assignment", async () => {
    const subject = await makeSubject();
    await Application.create({ student: fx.student._id, subject: subject._id, status: "accepted" });
    expect(types(await run())).toEqual(["accepted_without_assignment"]);
  });

  it("detects a subject over its capacity", async () => {
    const subject = await makeSubject({ maxStudents: 1 });
    await assign(fx.student, subject);
    await assign(fx.studentWithoutAccount, subject);
    expect(types(await run())).toEqual(["over_capacity"]);
  });

  it("detects a supervisor who is not the teacher of the subject", async () => {
    await assign(fx.student, await makeSubject(), { teacherId: fx.teacherWithoutAccount._id });
    expect(types(await run())).toEqual(["teacher_mismatch"]);
  });

  it("detects an assignment on a subject that is not published", async () => {
    await assign(fx.student, await makeSubject({ status: "refused" }));
    expect(types(await run())).toEqual(["subject_not_published"]);
  });

  it("detects an assignment pointing to a record that no longer exists", async () => {
    const ghost = await makeStudent();
    await assign(ghost, await makeSubject());
    await Student.deleteOne({ _id: ghost._id });
    expect(types(await run())).toEqual(["orphan_reference"]);
  });

  it("warns about a pending application of an assigned student", async () => {
    await assign(fx.student, await makeSubject());
    await Application.create({ student: fx.student._id, subject: (await makeSubject())._id });
    const body = await run();
    expect(types(body)).toEqual(["pending_for_assigned_student"]);
    expect(body.summary).toMatchObject({ errors: 0, warnings: 1 });
  });

  it("lists errors before warnings and records each run in the audit log", async () => {
    await assign(fx.student, await makeSubject(), { applicationStatus: "pending" });
    await Application.create({ student: fx.student._id, subject: (await makeSubject())._id });

    const body = await run();
    expect(body.issues.map((issue) => issue.severity)).toEqual(["error", "warning"]);

    const log = await AuditLog.findOne({ action: "assignment.consistency_check" }).lean();
    expect(log.outcome).toBe("success");
    expect(log.details).toMatchObject({ errors: 1, warnings: 1 });
  });
});

describe("Export", () => {
  it("builds an Excel file with the right columns and rows", async () => {
    await assign(fx.student, await makeSubject({ title: "Mon sujet exporté" }));

    const res = await download(admin, { format: "xlsx" });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("spreadsheetml");
    expect(res.headers["content-disposition"]).toBe(
      `attachment; filename="etat-des-affectations-${RULES.CURRENT_ACADEMIC_YEAR}.xlsx"`
    );
    expect(res.headers["cache-control"]).toBe("no-store");

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);
    const sheet = workbook.getWorksheet("Affectations");

    let headerRow = 0;
    sheet.eachRow((row, number) => {
      if (!headerRow && row.getCell(1).value === "N° étudiant") headerRow = number;
    });
    expect(headerRow).toBeGreaterThan(0);
    expect(sheet.getRow(headerRow).values.slice(1)).toEqual([
      "N° étudiant", "Nom et prénom", "E-mail", "Formation", "Spécialité", "Groupe",
      "Sujet de PFE", "Encadrant", "Date d'affectation", "Statut",
    ]);

    const data = [];
    sheet.eachRow((row, number) => { if (number > headerRow) data.push(row.values.slice(1)); });
    expect(data).toHaveLength(2); // the assigned student and the unassigned one
    const assigned = data.find((row) => row[9] === "Affecté");
    expect(assigned[6]).toBe("Mon sujet exporté");
    expect(assigned[7]).toBe("Teacher1 Test");
    expect(assigned[8]).toBeInstanceOf(Date);
  });

  it("applies the filters to the exported rows", async () => {
    await assign(fx.student, await makeSubject());
    const res = await download(admin, { format: "xlsx", status: "assigned" });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);
    const sheet = workbook.getWorksheet("Affectations");
    const statuses = [];
    sheet.eachRow((row) => {
      if (["Affecté", "Non affecté", "En attente"].includes(row.getCell(10).value)) statuses.push(row.getCell(10).value);
    });
    expect(statuses).toEqual(["Affecté"]);
  });

  it("neutralizes texts that Excel could read as formulas", async () => {
    const attacker = await makeStudent({ lastName: "=CMD|' /C calc'!A0", firstName: "Eve" });
    await assign(attacker, await makeSubject({ title: "+1+1 sujet piégé" }));

    const res = await download(admin, { format: "xlsx" });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);
    const sheet = workbook.getWorksheet("Affectations");

    const cells = [];
    sheet.eachRow((row) => { cells.push(String(row.getCell(2).value), String(row.getCell(7).value)); });
    expect(cells.some((value) => value.startsWith("'=CMD"))).toBe(true);
    expect(cells.some((value) => value.startsWith("'+1+1"))).toBe(true);
    expect(cells.some((value) => /^[=+]/.test(value))).toBe(false);
  });

  it("builds a PDF file", async () => {
    await assign(fx.student, await makeSubject());
    const res = await download(admin, { format: "pdf" });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    expect(res.headers["content-disposition"]).toContain('attachment; filename="etat-des-affectations-');
    expect(res.body.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("builds a multi-page PDF without failing", async () => {
    for (let i = 0; i < 60; i++) await makeStudent();
    const res = await download(admin, { format: "pdf" });
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(5000);
  });

  it("refuses a missing or unknown format and unknown parameters", async () => {
    expect((await admin.get(`${BASE}/export`)).status).toBe(400);
    expect((await admin.get(`${BASE}/export?format=csv`)).status).toBe(400);
    expect((await admin.get(`${BASE}/export?format=pdf&page=2`)).status).toBe(400);
    expect((await admin.get(`${BASE}/export?format=pdf&filename=evil.exe`)).status).toBe(400);
  });

  it("records every export in the audit log", async () => {
    await download(admin, { format: "xlsx" });
    const log = await AuditLog.findOne({ action: "assignment.export" }).lean();
    expect(log.outcome).toBe("success");
    expect(log.details).toMatchObject({ format: "xlsx", rows: 2 });
    expect(String(log.actor)).toBe(String(fx.admin._id));
  });
});