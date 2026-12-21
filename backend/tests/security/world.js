// =====================================================
// backend/tests/security/world.js
// The cast of the security tests: an administrator, two teachers (A, B)
// and two students (A, B), all logged in, plus builders for the data
// the attacks need. useWorld() registers the hooks: a clean database and
// a clean upload folder for EVERY test.
// Naming: "A" owns things, "B" is the attacker.
// =====================================================

import { beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import { connectDatabase, disconnectDatabase } from "../../src/config/db.js";
import { env } from "../../src/config/env.js";
import {
  Student, Subject, Application, Assignment, DocumentFile, Teacher, Room, TimeSlot,
} from "../../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../../src/config/constants.js";
import {
  resetDatabase, createFixtures, createTeacherAccount, createStudentAccount, loginAs, withSession,
} from "../helpers.js";

// ---------- Constants ----------
export const GHOST_ID = "aaaaaaaaaaaaaaaaaaaaaaaa"; // a well-formed identifier that exists nowhere

export const VALID_SUBJECT = Object.freeze({
  title: "Détection de fraude bancaire",
  domain: SUBJECT_DOMAINS[0],
  description: "Description détaillée du sujet de projet de fin d'études.",
  problem: "Comment détecter automatiquement les transactions frauduleuses ?",
  objectives: "Concevoir, entraîner et évaluer un modèle de détection.",
  technologies: ["Python", "scikit-learn"],
  maxStudents: 1,
});

let counter = 0;
const applicationSlots = new Map(); // student id -> next quota slot

// A date N days from today, as "YYYY-MM-DD"
export const iso = (days) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

// ---------- The cast ----------
async function createWorld() {
  const fx = await createFixtures();
  const teacherBUser = await createTeacherAccount(fx.teacherWithoutAccount);
  const studentBUser = await createStudentAccount(fx.studentWithoutAccount);

  // "logins" keep the raw agent and CSRF token (to forge requests by hand)
  const logins = {
    admin: await loginAs(fx.admin.email),
    teacherA: await loginAs(fx.teacherUser.email),
    teacherB: await loginAs(teacherBUser.email),
    studentA: await loginAs(fx.studentUser.email),
    studentB: await loginAs(studentBUser.email),
  };
  const sessions = Object.fromEntries(
    Object.entries(logins).map(([name, login]) => [name, withSession(login)])
  );
  return { fx, teacherBUser, studentBUser, logins, sessions };
}

export function useWorld() {
  const world = {};
  beforeAll(async () => { await connectDatabase(); });
  afterAll(async () => { await disconnectDatabase(); });
  beforeEach(async () => {
    applicationSlots.clear();
    await resetDatabase();
    Object.assign(world, await createWorld());
  });
  afterEach(async () => {
    if (!env.UPLOAD_DIR.includes("pfe-test-uploads")) {
      throw new Error(`Refusing to clean "${env.UPLOAD_DIR}": it is not a test folder.`);
    }
    await fs.rm(env.UPLOAD_DIR, { recursive: true, force: true });
  });
  return world;
}

// A new student with an account and a session (for tests that need more than two)
export async function makeStudentWithSession() {
  counter += 1;
  const record = await Student.create({
    studentNumber: `X${counter}`, firstName: `Extra${counter}`, lastName: "Student",
    email: `extra${counter}@test.local`, formation: "Master 2", specialty: "GL", group: "G1",
  });
  const user = await createStudentAccount(record);
  return { record, user, session: withSession(await loginAs(user.email)) };
}

// ---------- Data builders (directly in the database) ----------
export function makeSubject({ teacherId, ...overrides }) {
  counter += 1;
  return Subject.create({
    teacher: teacherId, title: `Sujet de test numéro ${counter}`, domain: SUBJECT_DOMAINS[0],
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique du sujet.", objectives: "Objectifs du sujet.",
    technologies: ["Python"], maxStudents: 1, status: "validated",
    academicYear: RULES.CURRENT_ACADEMIC_YEAR, ...overrides,
  });
}

// Active applications (pending / accepted) hold a quota slot, like in the real flow
export function makeApplication({ studentId, subjectId, status = "pending" }) {
  const key = String(studentId);
  const holdsSlot = status === "pending";
  const slot = holdsSlot ? (applicationSlots.get(key) ?? 0) + 1 : undefined;
  if (holdsSlot) applicationSlots.set(key, slot);
  return Application.create({
    student: studentId, subject: subjectId, status, ...(holdsSlot ? { slot } : {}),
  });
}

export async function makeAssignment({ studentRecord, teacherId, subject }) {
  const target = subject ?? (await makeSubject({ teacherId }));
  const application = await Application.create({
    student: studentRecord._id, subject: target._id, status: "accepted",
  });
  return Assignment.create({
    student: studentRecord._id, subject: target._id, teacher: teacherId,
    application: application._id,
    assignedBy: (await Teacher.findById(teacherId))._id, // any valid id will do
  });
}

// ---------- Files ----------
export const makePdf = (label = "", catalogExtra = "") =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog ${catalogExtra} >>\nendobj\n% ${label}\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`,
    "latin1"
  );

export const attach = (req, buffer, filename = "document.pdf", contentType = "application/pdf") =>
  req.attach("file", buffer, { filename, contentType });

export const studentUpload = (session, type, buffer = makePdf()) =>
  attach(session.post(`/api/student/dossier/${type}`), buffer);

export const teacherUpload = (session, assignment, buffer = makePdf()) =>
  attach(session.post(`/api/teacher/dossiers/${assignment._id}/authorization`), buffer);

const binary = (res, callback) => {
  res.setEncoding("binary");
  res.data = "";
  res.on("data", (chunk) => { res.data += chunk; });
  res.on("end", () => callback(null, Buffer.from(res.data, "binary")));
};
// The body of a download is ALWAYS a Buffer (use bodyText() to read an error)
export const download = (session, id, query = "") =>
  session.get(`/api/documents/${id}/download${query}`).buffer(true).parse(binary);
export const bodyText = (res) => (Buffer.isBuffer(res.body) ? res.body.toString("utf8") : JSON.stringify(res.body));

// The PDF files that exist on the disk
export async function storedFiles() {
  try {
    return (await fs.readdir(env.UPLOAD_DIR, { recursive: true })).filter((name) => name.endsWith(".pdf"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

// Authorization (teacher) + thesis + plagiarism report (student): a complete dossier.
// Returns the document ids by type.
export async function completeDossier(w, assignment) {
  const results = [
    await teacherUpload(w.sessions.teacherA, assignment, makePdf("authorization")),
    await studentUpload(w.sessions.studentA, "final_thesis", makePdf("thesis")),
    await studentUpload(w.sessions.studentA, "plagiarism_report", makePdf("plagiarism")),
  ];
  if (results.some((res) => res.status !== 201)) {
    throw new Error(`Test setup failed: the deposits answered ${results.map((res) => res.status)}`);
  }
  const documents = await DocumentFile.find({ assignment: assignment._id });
  return Object.fromEntries(documents.map((document) => [document.type, String(document._id)]));
}

// ---------- Defense resources ----------
export async function makeDefenseResources() {
  counter += 1;
  const jury = await Teacher.create(
    [1, 2, 3].map((n) => ({
      teacherNumber: `SJ${counter}${n}`, firstName: `Jury${n}`, lastName: "Security",
      email: `jurysec${counter}${n}@test.local`, department: "Informatique",
      canBeJuryMember: true, canBeJuryPresident: true,
    }))
  );
  const [room1, room2] = await Room.create([{ name: `Salle S${counter}a` }, { name: `Salle S${counter}b` }]);
  const [slot1, slot2] = await TimeSlot.create([
    { label: "Matin 1", startTime: "08:30", endTime: "09:30" },
    { label: "Matin 2", startTime: "09:30", endTime: "10:30" },
  ]);
  return { jury, room1, room2, slot1, slot2 };
}

export const scheduleBody = (assignment, resources, overrides = {}) => ({
  assignmentId: String(assignment._id),
  date: iso(30),
  timeSlotId: String(resources.slot1._id),
  roomId: String(resources.room1._id),
  jury: resources.jury.map((teacher) => String(teacher._id)),
  presidentId: String(resources.jury[0]._id),
  ...overrides,
});