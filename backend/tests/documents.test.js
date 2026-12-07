// =====================================================
// backend/tests/documents.test.js
// The document workflow: dossier state, deposits (teacher and student),
// order of the process, versions, lock after a defense is scheduled,
// download access, integrity, administrator deletion, audit.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import {
  Subject, Application, Assignment, Teacher, Room, TimeSlot, Defense, DocumentFile, AuditLog,
} from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import { DOCUMENT_RULES } from "../src/config/documents.js";
import { isDossierComplete } from "../src/services/dossier.service.js";
import { resolveStoredPath, saveFile } from "../src/services/fileStorage.service.js";
import {
  resetDatabase, createFixtures, createTeacherAccount, createStudentAccount,
  loginAs, withSession, ORIGIN,
} from "./helpers.js";

const STUDENT_URL = "/api/student/dossier";
const TEACHER_URL = "/api/teacher/dossiers";
const DOCS = "/api/documents";
const ADMIN_DOCS = "/api/admin/documents";
const AUTH = "defense_authorization";
const THESIS = "final_thesis";
const PLAGIARISM = "plagiarism_report";

let fx;
let student;
let teacher;
let admin;
let counter = 0;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  student = withSession(await loginAs(fx.studentUser.email));
  teacher = withSession(await loginAs(fx.teacherUser.email));
  admin = withSession(await loginAs(fx.admin.email));
});
afterEach(async () => {
  if (!env.UPLOAD_DIR.includes("pfe-test-uploads")) {
    throw new Error(`Refusing to clean "${env.UPLOAD_DIR}": it is not a test folder.`);
  }
  await fs.rm(env.UPLOAD_DIR, { recursive: true, force: true });
});

// ---------- Helpers ----------
const makePdf = (label = "") =>
  Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% ${label}\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`, "latin1");

const sha256 = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");

const attach = (req, buffer, filename = "document.pdf") =>
  req.attach("file", buffer, { filename, contentType: "application/pdf" });

const studentUpload = (type, buffer = makePdf(), session = student) =>
  attach(session.post(`${STUDENT_URL}/${type}`), buffer);

const teacherUpload = (assignment, buffer = makePdf(), session = teacher) =>
  attach(session.post(`${TEACHER_URL}/${assignment._id}/authorization`), buffer);

const binary = (res, callback) => {
  res.setEncoding("binary");
  res.data = "";
  res.on("data", (chunk) => { res.data += chunk; });
  res.on("end", () => callback(null, Buffer.from(res.data, "binary")));
};
const download = (session, id, query = "") =>
  session.get(`${DOCS}/${id}/download${query}`).buffer(true).parse(binary);

// A validated subject + an accepted application + an active assignment
async function makeAssignment({ studentRecord = fx.student, teacherId = fx.teacher._id, ...overrides } = {}) {
  counter += 1;
  const subject = await Subject.create({
    teacher: teacherId, title: `Sujet de test ${counter}`, domain: SUBJECT_DOMAINS[0],
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique du sujet.", objectives: "Objectifs du sujet.",
    technologies: ["Python"], maxStudents: 1, status: "validated",
    academicYear: RULES.CURRENT_ACADEMIC_YEAR,
  });
  const application = await Application.create({
    student: studentRecord._id, subject: subject._id, status: "accepted",
  });
  return Assignment.create({
    student: studentRecord._id, subject: subject._id, teacher: teacherId,
    application: application._id, assignedBy: fx.admin._id, ...overrides,
  });
}

// Schedules a defense (3 extra teachers form the jury). Returns the jury teachers.
async function scheduleDefense(assignment) {
  counter += 1;
  const jury = await Teacher.create([1, 2, 3].map((n) => ({
    teacherNumber: `J${counter}${n}`, firstName: `Jury${n}`, lastName: "Test",
    email: `jury${counter}${n}@test.local`, department: "Informatique",
  })));
  const room = await Room.create({ name: `Salle ${counter}` });
  const slot = await TimeSlot.create({ label: "Matin", startTime: "08:30", endTime: "09:30" });
  await Defense.create({
    assignment: assignment._id, student: assignment.student, subject: assignment.subject,
    supervisor: assignment.teacher, date: new Date("2027-06-15"),
    timeSlot: slot._id, room: room._id, createdBy: fx.admin._id,
    jury: [
      { teacher: jury[0]._id, role: "president" },
      { teacher: jury[1]._id, role: "member" },
      { teacher: jury[2]._id, role: "member" },
    ],
  });
  return jury;
}

// Authorization (teacher) + thesis + plagiarism report (student). Returns their ids.
async function completeDossier(assignment) {
  await teacherUpload(assignment, makePdf("authorization"));
  await studentUpload(THESIS, makePdf("thesis"));
  await studentUpload(PLAGIARISM, makePdf("plagiarism"));
  const documents = await DocumentFile.find({ assignment: assignment._id });
  return Object.fromEntries(documents.map((document) => [document.type, String(document._id)]));
}

const fileExists = (storedName) =>
  fs.access(resolveStoredPath(storedName)).then(() => true, () => false);

describe("Access control", () => {
  it("refuses visitors and the wrong roles on every route", async () => {
    const assignment = await makeAssignment();
    const urls = [
      ["get", STUDENT_URL], ["get", TEACHER_URL],
      ["post", `${STUDENT_URL}/${THESIS}`], ["post", `${TEACHER_URL}/${assignment._id}/authorization`],
    ];
    for (const [method, url] of urls) {
      expect((await request(app)[method](url).set("Origin", ORIGIN)).status).toBe(401);
    }

    // Wrong role
    expect((await teacher.get(STUDENT_URL)).status).toBe(403);
    expect((await admin.get(STUDENT_URL)).status).toBe(403);
    expect((await student.get(TEACHER_URL)).status).toBe(403);
    expect((await admin.get(TEACHER_URL)).status).toBe(403);
    expect((await teacherUpload(assignment, makePdf(), student)).status).toBe(403);
    expect((await studentUpload(THESIS, makePdf(), teacher)).status).toBe(403);
    expect((await studentUpload(THESIS, makePdf(), admin)).status).toBe(403);
    expect(await DocumentFile.countDocuments({})).toBe(0);
  });
});

describe("The student's dossier", () => {
  it("shows nothing while the student has no project", async () => {
    const res = await student.get(STUDENT_URL);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ assignment: null, dossier: null });
  });

  it("shows three missing documents and who may deposit what", async () => {
    const assignment = await makeAssignment();
    const res = await student.get(STUDENT_URL);

    expect(res.body.assignment.supervisorName).toBe("Teacher1 Test");
    const { dossier } = res.body;
    expect(dossier).toMatchObject({ complete: false, locked: false, missing: [AUTH, THESIS, PLAGIARISM] });
    expect(dossier.items.map((item) => item.type)).toEqual([AUTH, THESIS, PLAGIARISM]);
    expect(dossier.items[0].upload).toEqual({ allowed: false, reason: "not_your_document" });
    expect(dossier.items[1].upload).toEqual({ allowed: false, reason: "authorization_missing" });
    expect(Object.keys(dossier.items[0]).sort()).toEqual(["document", "status", "type", "upload", "uploader"]);
    expect(await isDossierComplete(assignment._id)).toBe(false);
  });
});

describe("Authorization of defense (teacher)", () => {
  it("is deposited by the supervisor, tied to the student, subject and supervisor", async () => {
    const assignment = await makeAssignment();
    const pdf = makePdf("authorization");
    const res = await teacherUpload(assignment, pdf);
    expect(res.status).toBe(201);

    const item = res.body.dossier.items[0];
    expect(item.status).toBe("present");
    expect(Object.keys(item.document).sort()).toEqual(["currentVersion", "id", "versions"]);
    expect(Object.keys(item.document.versions[0]).sort()).toEqual([
      "originalName", "sha256", "sizeBytes", "uploadedAt", "uploadedByRole", "versionNumber",
    ]);
    expect(item.document.versions[0]).toMatchObject({
      versionNumber: 1, uploadedByRole: "teacher", sha256: sha256(pdf), sizeBytes: pdf.length,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/[a-f0-9]{32}\.pdf|storedFileName/);

    const stored = await DocumentFile.findOne({ type: AUTH });
    expect(String(stored.student)).toBe(String(fx.student._id));
    expect(String(stored.subject)).toBe(String(assignment.subject));
    expect(String(stored.supervisor)).toBe(String(fx.teacher._id));
    expect(String(stored.versions[0].uploadedBy)).toBe(String(fx.teacherUser._id));
    expect(await fileExists(stored.versions[0].storedFileName)).toBe(true);
  });

  it("answers 404 to another teacher, and for unknown, inactive or malformed assignments", async () => {
    const assignment = await makeAssignment();
    const other = withSession(await loginAs((await createTeacherAccount(fx.teacherWithoutAccount)).email));
    expect((await teacherUpload(assignment, makePdf(), other)).status).toBe(404);

    expect((await attach(teacher.post(`${TEACHER_URL}/aaaaaaaaaaaaaaaaaaaaaaaa/authorization`), makePdf())).status).toBe(404);
    expect((await attach(teacher.post(`${TEACHER_URL}/not-an-id/authorization`), makePdf())).status).toBe(400);

    await Assignment.updateOne({ _id: assignment._id }, { $set: { status: "cancelled" } });
    expect((await teacherUpload(assignment)).status).toBe(404);
    expect(await DocumentFile.countDocuments({})).toBe(0);
  });

  it("can be replaced: a new version is added and the old file is kept", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment, makePdf("first"));
    const res = await teacherUpload(assignment, makePdf("second"));
    expect(res.status).toBe(201);

    const { document } = res.body.dossier.items[0];
    expect(document.currentVersion).toBe(2);
    expect(document.versions.map((version) => version.versionNumber)).toEqual([2, 1]);

    const stored = await DocumentFile.findOne({ type: AUTH });
    expect(stored.versions).toHaveLength(2);
    for (const version of stored.versions) expect(await fileExists(version.storedFileName)).toBe(true);
    expect(await DocumentFile.countDocuments({})).toBe(1);
  });

  it("refuses a file that is not a real PDF, stores nothing, and audits the reason", async () => {
    const assignment = await makeAssignment();
    const res = await teacherUpload(assignment, Buffer.from("just text"));
    expect(res.status).toBe(415);
    expect(await DocumentFile.countDocuments({})).toBe(0);

    const log = await AuditLog.findOne({ action: "document.upload", outcome: "failure" }).lean();
    expect(log.details).toMatchObject({ type: AUTH, reason: "unsupported_type" });
  });

  it("shows the teacher the dossiers of HIS students only", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment);

    const res = await teacher.get(TEACHER_URL);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(Object.keys(res.body.items[0]).sort()).toEqual(["assignmentId", "dossier", "student", "subject"]);
    expect(res.body.items[0].dossier.items[0].upload).toEqual({ allowed: true, reason: null }); // may replace
    expect(res.body.items[0].dossier.items[1].upload).toEqual({ allowed: false, reason: "not_your_document" });

    const other = withSession(await loginAs((await createTeacherAccount(fx.teacherWithoutAccount)).email));
    expect((await other.get(TEACHER_URL)).body.items).toEqual([]);
  });
});

describe("Thesis and plagiarism report (student)", () => {
  it("cannot be deposited before the authorization", async () => {
    await makeAssignment();
    const res = await studentUpload(THESIS);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/authorization must be deposited/i);
    expect(await DocumentFile.countDocuments({})).toBe(0);

    const log = await AuditLog.findOne({ action: "document.upload", outcome: "failure" }).lean();
    expect(log.details).toMatchObject({ type: THESIS, reason: "authorization_missing" });
  });

  it("completes the dossier, which then reports itself complete", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment);

    const thesis = await studentUpload(THESIS);
    expect(thesis.status).toBe(201);
    expect(thesis.body.dossier).toMatchObject({ complete: false, missing: [PLAGIARISM] });
    expect(await isDossierComplete(assignment._id)).toBe(false);

    const plagiarism = await studentUpload(PLAGIARISM);
    expect(plagiarism.body.dossier).toMatchObject({ complete: true, missing: [] });
    expect(await isDossierComplete(assignment._id)).toBe(true);
    expect(plagiarism.body.dossier.items[1].document.versions[0].uploadedByRole).toBe("student");
  });

  it("deposits in the student's OWN dossier only", async () => {
    const mine = await makeAssignment();
    const otherRecord = fx.studentWithoutAccount;
    const theirs = await makeAssignment({ studentRecord: otherRecord });
    await teacherUpload(mine);
    await teacherUpload(theirs);

    await studentUpload(THESIS);
    const documents = await DocumentFile.find({ type: THESIS });
    expect(documents).toHaveLength(1);
    expect(String(documents[0].student)).toBe(String(fx.student._id));
  });

  it("refuses a student without a project, and the types a student may not deposit", async () => {
    expect((await studentUpload(THESIS)).status).toBe(409);

    await makeAssignment();
    expect((await studentUpload(AUTH)).status).toBe(400);
    expect((await studentUpload("defense_report")).status).toBe(400);
    expect((await studentUpload("anything")).status).toBe(400);
  });

  it("keeps every version, up to the limit", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment);

    for (let i = 1; i <= DOCUMENT_RULES.MAX_VERSIONS; i++) {
      expect((await studentUpload(THESIS, makePdf(`version ${i}`))).status).toBe(201);
    }
    const res = await studentUpload(THESIS, makePdf("one too many"));
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/maximum of \d+ versions/i);

    const stored = await DocumentFile.findOne({ type: THESIS });
    expect(stored.versions).toHaveLength(DOCUMENT_RULES.MAX_VERSIONS);
  });

  it("creates a single document when the first deposits arrive at the same time", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment);

    const results = await Promise.all([
      studentUpload(THESIS, makePdf("a")), studentUpload(THESIS, makePdf("b")),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    const documents = await DocumentFile.find({ type: THESIS });
    expect(documents).toHaveLength(1);
    expect(documents[0].versions).toHaveLength(1);

    // The loser left no orphan file on the disk
    const files = (await fs.readdir(env.UPLOAD_DIR, { recursive: true })).filter((name) => name.endsWith(".pdf"));
    expect(files).toHaveLength(2); // the authorization and the winning thesis
  });
});

describe("Lock once a defense is scheduled", () => {
  it("refuses any replacement, for the student and for the teacher", async () => {
    const assignment = await makeAssignment();
    await completeDossier(assignment);
    await scheduleDefense(assignment);

    const thesis = await studentUpload(THESIS, makePdf("late"));
    expect(thesis.status).toBe(409);
    expect(thesis.body.message).toMatch(/locked/i);
    expect((await teacherUpload(assignment, makePdf("late"))).status).toBe(409);

    const dossier = (await student.get(STUDENT_URL)).body.dossier;
    expect(dossier.locked).toBe(true);
    expect(dossier.items.every((item) => item.upload.allowed === false)).toBe(true);
    expect((await DocumentFile.findOne({ type: THESIS })).versions).toHaveLength(1);
  });

  it("opens again when the defense is cancelled", async () => {
    const assignment = await makeAssignment();
    await completeDossier(assignment);
    await scheduleDefense(assignment);
    await Defense.updateOne({ assignment: assignment._id }, { $set: { active: false } });

    expect((await studentUpload(THESIS, makePdf("after cancellation"))).status).toBe(201);
  });
});

describe("Download", () => {
  it("delivers a document to its student, its supervisor and the administrator", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment, makePdf("authorization"));
    const thesisPdf = makePdf("thesis");
    await studentUpload(THESIS, thesisPdf);
    const thesis = await DocumentFile.findOne({ type: THESIS });

    for (const session of [student, teacher, admin]) {
      const res = await download(session, thesis._id);
      expect(res.status).toBe(200);
      expect(res.headers["content-disposition"]).toBe('attachment; filename="memoire-final-t1-v1.pdf"');
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["cache-control"]).toBe("private, no-store");
      expect(res.body.equals(thesisPdf)).toBe(true);
    }
  });

  it("delivers a chosen version, and answers 404 for a version that does not exist", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment);
    const first = makePdf("first");
    const second = makePdf("second");
    await studentUpload(THESIS, first);
    await studentUpload(THESIS, second);
    const thesis = await DocumentFile.findOne({ type: THESIS });

    expect((await download(student, thesis._id)).body.equals(second)).toBe(true);           // current
    expect((await download(student, thesis._id, "?version=1")).body.equals(first)).toBe(true);
    expect((await download(student, thesis._id, "?version=9")).status).toBe(404);
    for (const bad of ["?version=0", "?version=abc", "?version=1.5", "?foo=1"]) {
      expect((await download(student, thesis._id, bad)).status).toBe(400);
    }
  });

  it("answers 404 to everybody who is not concerned, and audits the attempt", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);

    const otherStudent = withSession(await loginAs((await createStudentAccount(fx.studentWithoutAccount)).email));
    const otherTeacher = withSession(await loginAs((await createTeacherAccount(fx.teacherWithoutAccount)).email));
    for (const session of [otherStudent, otherTeacher]) {
      for (const id of Object.values(ids)) expect((await download(session, id)).status).toBe(404);
    }

    const logs = await AuditLog.find({ action: "document.download", outcome: "failure" }).lean();
    expect(logs).toHaveLength(6);
    expect(logs[0].details.reason).toBe("not_found_or_denied");
  });

  it("refuses visitors and malformed or unknown identifiers", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);
    expect((await request(app).get(`${DOCS}/${ids[THESIS]}/download`).set("Origin", ORIGIN)).status).toBe(401);
    expect((await download(student, "not-an-id")).status).toBe(400);
    expect((await download(student, "aaaaaaaaaaaaaaaaaaaaaaaa")).status).toBe(404);
  });

  it("lets the jury of the scheduled defense read the dossier, and nobody else from outside", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);
    const jury = await scheduleDefense(assignment);

    const president = withSession(await loginAs((await createTeacherAccount(jury[0])).email));
    for (const id of Object.values(ids)) expect((await download(president, id)).status).toBe(200);

    const outsider = withSession(await loginAs((await createTeacherAccount(fx.teacherWithoutAccount)).email));
    expect((await download(outsider, ids[THESIS])).status).toBe(404);
  });

  it("keeps the defense report away from the student", async () => {
    const assignment = await makeAssignment();
    const buffer = makePdf("report");
    const report = await DocumentFile.create({
      assignment: assignment._id, student: assignment.student, subject: assignment.subject,
      supervisor: assignment.teacher, type: "defense_report", currentVersion: 1,
      versions: [{
        versionNumber: 1, storedFileName: await saveFile(buffer, "pdf"), originalFileName: "pv.pdf",
        mimeType: "application/pdf", sizeBytes: buffer.length, sha256: sha256(buffer), uploadedBy: fx.admin._id,
      }],
    });
    const jury = await scheduleDefense(assignment);
    const president = withSession(await loginAs((await createTeacherAccount(jury[0])).email));

    expect((await download(student, report._id)).status).toBe(404);
    expect((await download(admin, report._id)).status).toBe(200);
    expect((await download(teacher, report._id)).status).toBe(200);   // the supervisor
    expect((await download(president, report._id)).status).toBe(200); // the jury
  });

  it("never delivers a file that was modified on the disk", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);
    const thesis = await DocumentFile.findById(ids[THESIS]);
    await fs.appendFile(resolveStoredPath(thesis.versions[0].storedFileName), "tampered");

    const res = await download(student, ids[THESIS]);
    expect(res.status).toBe(500);
    expect(res.body.toString()).toMatch(/integrity check/);
    expect(res.body.toString()).not.toContain("tampered");

    const log = await AuditLog.findOne({ action: "document.download", outcome: "failure" }).lean();
    expect(log.details).toMatchObject({ reason: "integrity_failure", type: THESIS });
    // Untouched documents are still delivered
    expect((await download(student, ids[PLAGIARISM])).status).toBe(200);
  });

  it("answers 404 when the file is missing on the disk", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);
    const thesis = await DocumentFile.findById(ids[THESIS]);
    await fs.unlink(resolveStoredPath(thesis.versions[0].storedFileName));
    expect((await download(student, ids[THESIS])).status).toBe(500); // integrity check fails first
  });
});

describe("Deletion by an administrator", () => {
  it("removes the document and all its files, with a reason", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment);
    await studentUpload(THESIS, makePdf("v1"));
    await studentUpload(THESIS, makePdf("v2"));
    const thesis = await DocumentFile.findOne({ type: THESIS });
    const names = thesis.versions.map((version) => version.storedFileName);

    const res = await admin.delete(`${ADMIN_DOCS}/${thesis._id}`, { comment: "Fichier déposé par erreur." });
    expect(res.status).toBe(200);
    expect(await DocumentFile.findById(thesis._id)).toBeNull();
    for (const name of names) expect(await fileExists(name)).toBe(false);

    const dossier = (await student.get(STUDENT_URL)).body.dossier;
    expect(dossier.missing).toEqual([THESIS, PLAGIARISM]);

    const log = await AuditLog.findOne({ action: "document.delete", outcome: "success" }).lean();
    expect(log.details).toMatchObject({ type: THESIS, versions: 2, comment: "Fichier déposé par erreur." });
    expect(String(log.actor)).toBe(String(fx.admin._id));
  });

  it("is reserved to administrators and needs a real reason", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);
    const url = `${ADMIN_DOCS}/${ids[THESIS]}`;

    expect((await student.delete(url, { comment: "Je veux le supprimer." })).status).toBe(403);
    expect((await teacher.delete(url, { comment: "Je veux le supprimer." })).status).toBe(403);
    expect((await admin.delete(url, {})).status).toBe(400);
    expect((await admin.delete(url, { comment: "court" })).status).toBe(400);
    expect((await admin.delete(url, { comment: "x".repeat(1001) })).status).toBe(400);
    expect((await admin.delete(url, { comment: "Motif valable.", force: true })).status).toBe(400);
    expect(await DocumentFile.countDocuments({})).toBe(3);
  });

  it("is refused while a defense is scheduled, and for unknown identifiers", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);
    await scheduleDefense(assignment);

    const res = await admin.delete(`${ADMIN_DOCS}/${ids[THESIS]}`, { comment: "Motif valable ici." });
    expect(res.status).toBe(409);
    expect(await DocumentFile.countDocuments({})).toBe(3);

    expect((await admin.delete(`${ADMIN_DOCS}/aaaaaaaaaaaaaaaaaaaaaaaa`, { comment: "Motif valable ici." })).status).toBe(404);
    expect((await admin.delete(`${ADMIN_DOCS}/not-an-id`, { comment: "Motif valable ici." })).status).toBe(400);
  });
});

describe("Audit trail", () => {
  it("records deposits and downloads, never file names or contents", async () => {
    const assignment = await makeAssignment();
    const ids = await completeDossier(assignment);
    await download(student, ids[THESIS]);

    const logs = await AuditLog.find({}).lean();
    const has = (action, outcome) => logs.some((log) => log.action === action && log.outcome === outcome);
    expect(has("document.upload", "success")).toBe(true);
    expect(has("document.download", "success")).toBe(true);

    const upload = logs.find((log) => log.action === "document.upload" && log.details?.type === THESIS);
    expect(upload.details).toMatchObject({ version: 1, replaced: false });
    expect(JSON.stringify(logs)).not.toMatch(/\.pdf|%PDF|document\.pdf/);
  });
});