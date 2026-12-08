// =====================================================
// backend/tests/notifications.test.js
// Notification routes (isolation between users, reading) and the events
// that create notifications (who is told what), including resilience.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import fs from "node:fs/promises";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { Subject, Application, Assignment, Notification, DocumentFile, User } from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

const BASE = "/api/notifications";
const VALID_SUBJECT = {
  title: "Détection de fraude bancaire",
  domain: SUBJECT_DOMAINS[0],
  description: "Description détaillée du sujet de projet de fin d'études.",
  problem: "Comment détecter automatiquement les transactions frauduleuses ?",
  objectives: "Concevoir, entraîner et évaluer un modèle de détection.",
  technologies: ["Python"],
  maxStudents: 1,
};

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
  vi.restoreAllMocks();
  if (!env.UPLOAD_DIR.includes("pfe-test-uploads")) {
    throw new Error(`Refusing to clean "${env.UPLOAD_DIR}": it is not a test folder.`);
  }
  await fs.rm(env.UPLOAD_DIR, { recursive: true, force: true });
});

// ---------- Helpers ----------
const makePdf = (label = "") =>
  Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% ${label}\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`, "latin1");
const attach = (req, buffer) => req.attach("file", buffer, { filename: "doc.pdf", contentType: "application/pdf" });

const notificationsOf = (user, type) =>
  Notification.find({ user: user._id, ...(type ? { type } : {}) }).lean();

async function makeSubject(overrides = {}) {
  counter += 1;
  return Subject.create({
    ...VALID_SUBJECT, teacher: fx.teacher._id, title: `Sujet de test ${counter}`,
    status: "validated", academicYear: RULES.CURRENT_ACADEMIC_YEAR, ...overrides,
  });
}

async function makeAssignment() {
  const subject = await makeSubject();
  const application = await Application.create({ student: fx.student._id, subject: subject._id, status: "accepted" });
  return Assignment.create({
    student: fx.student._id, subject: subject._id, teacher: fx.teacher._id,
    application: application._id, assignedBy: fx.admin._id,
  });
}

const teacherUpload = (assignment, session = teacher) =>
  attach(session.post(`/api/teacher/dossiers/${assignment._id}/authorization`), makePdf("auth"));
const studentUpload = (type, label = type) =>
  attach(student.post(`/api/student/dossier/${type}`), makePdf(label));

describe("Notification routes", () => {
  it("refuses visitors and lets every role read its own list", async () => {
    expect((await request(app).get(BASE).set("Origin", ORIGIN)).status).toBe(401);
    expect((await request(app).get(`${BASE}/unread-count`).set("Origin", ORIGIN)).status).toBe(401);
    for (const session of [student, teacher, admin]) {
      expect((await session.get(BASE)).status).toBe(200);
    }
  });

  it("lists only my notifications, newest first, with exact fields", async () => {
    await Notification.create({ user: fx.studentUser._id, type: "t", title: "Ancienne", message: "m1", link: "/etudiant/projet" });
    await Notification.create({ user: fx.studentUser._id, type: "t", title: "Récente", message: "m2" });
    await Notification.create({ user: fx.teacherUser._id, type: "t", title: "Pour l'enseignant", message: "m3" });

    const res = await student.get(BASE);
    expect(res.body.items.map((item) => item.title)).toEqual(["Récente", "Ancienne"]);
    expect(res.body).toMatchObject({ total: 2, unreadCount: 2 });
    expect(Object.keys(res.body.items[0]).sort()).toEqual([
      "createdAt", "id", "link", "message", "read", "title", "type",
    ]);
    expect(JSON.stringify(res.body)).not.toContain("Pour l'enseignant");
  });

  it("filters unread ones, paginates, and refuses bad parameters", async () => {
    for (let i = 0; i < 5; i++) {
      await Notification.create({ user: fx.studentUser._id, type: "t", title: `N${i}`, message: "m" });
    }
    const first = (await student.get(BASE)).body.items[0];
    await student.post(`${BASE}/${first.id}/read`, {});

    expect((await student.get(`${BASE}?unread=true`)).body.total).toBe(4);
    const page = await student.get(`${BASE}?limit=2&page=3`);
    expect(page.body).toMatchObject({ total: 5, pages: 3 });
    expect(page.body.items).toHaveLength(1);

    for (const query of ["unread=maybe", "page=0", "limit=101", "foo=1"]) {
      expect((await student.get(`${BASE}?${query}`)).status).toBe(400);
    }
  });

  it("counts my unread notifications", async () => {
    await Notification.create({ user: fx.studentUser._id, type: "t", title: "A", message: "m" });
    await Notification.create({ user: fx.studentUser._id, type: "t", title: "B", message: "m" });
    await Notification.create({ user: fx.teacherUser._id, type: "t", title: "C", message: "m" });
    expect((await student.get(`${BASE}/unread-count`)).body.unreadCount).toBe(2);
  });

  it("marks one as read (and again, harmlessly), but never somebody else's", async () => {
    const mine = await Notification.create({ user: fx.studentUser._id, type: "t", title: "A", message: "m" });
    const theirs = await Notification.create({ user: fx.teacherUser._id, type: "t", title: "B", message: "m" });

    const res = await student.post(`${BASE}/${mine._id}/read`, {});
    expect(res.status).toBe(200);
    expect(res.body.notification.read).toBe(true);
    expect((await student.post(`${BASE}/${mine._id}/read`, {})).status).toBe(200);

    expect((await student.post(`${BASE}/${theirs._id}/read`, {})).status).toBe(404);
    expect((await Notification.findById(theirs._id)).readAt).toBeUndefined();
    expect((await student.post(`${BASE}/not-an-id/read`, {})).status).toBe(400);
    expect((await student.post(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa/read`, {})).status).toBe(404);
  });

  it("marks all of MY notifications as read and leaves the others alone", async () => {
    await Notification.create({ user: fx.studentUser._id, type: "t", title: "A", message: "m" });
    await Notification.create({ user: fx.studentUser._id, type: "t", title: "B", message: "m" });
    await Notification.create({ user: fx.teacherUser._id, type: "t", title: "C", message: "m" });

    const res = await student.post(`${BASE}/read-all`, {});
    expect(res.body.updated).toBe(2);
    expect((await student.get(`${BASE}/unread-count`)).body.unreadCount).toBe(0);
    expect((await teacher.get(`${BASE}/unread-count`)).body.unreadCount).toBe(1);
  });
});

describe("Subject events", () => {
  it("tells the administrators when a subject is submitted, and nobody else", async () => {
    const created = await teacher.post("/api/teacher/subjects", VALID_SUBJECT);
    await teacher.post(`/api/teacher/subjects/${created.body.subject.id}/submit`);

    const forAdmin = await notificationsOf(fx.admin, "subject_submitted");
    expect(forAdmin).toHaveLength(1);
    expect(forAdmin[0].message).toContain("Teacher1 Test");
    expect(forAdmin[0].link).toBe(`/admin/sujets/${created.body.subject.id}`);
    expect(await notificationsOf(fx.teacherUser)).toHaveLength(0);
  });

  it("tells the teacher about the administration's decisions, without the private comment", async () => {
    const created = await teacher.post("/api/teacher/subjects", VALID_SUBJECT);
    const id = created.body.subject.id;
    await teacher.post(`/api/teacher/subjects/${id}/submit`);
    await admin.post(`/api/admin/subjects/${id}/start-review`, {});
    await admin.post(`/api/admin/subjects/${id}/request-changes`, { comment: "COMMENTAIRE-PRIVE-DE-ADMIN" });

    const [notification] = await notificationsOf(fx.teacherUser, "subject_request_changes");
    expect(notification.title).toBe("Modifications demandées");
    expect(notification.link).toBe(`/enseignant/sujets/${id}`);
    expect(JSON.stringify(notification)).not.toContain("COMMENTAIRE-PRIVE");

    await teacher.post(`/api/teacher/subjects/${id}/submit`);
    await admin.post(`/api/admin/subjects/${id}/start-review`, {});
    await admin.post(`/api/admin/subjects/${id}/validate`, {});
    expect(await notificationsOf(fx.teacherUser, "subject_validate")).toHaveLength(1);
  });
});

describe("Application events", () => {
  it("tells the teacher when a student applies", async () => {
    const subject = await makeSubject();
    const res = await student.post("/api/student/applications", { subjectId: String(subject._id) });
    expect(res.status).toBe(201);

    const [notification] = await notificationsOf(fx.teacherUser, "application_received");
    expect(notification.message).toContain("Student1 Test");
    expect(notification.link).toBe("/enseignant/candidatures");
    expect(await notificationsOf(fx.studentUser)).toHaveLength(0);
  });

  it("tells the student when the teacher accepts or refuses", async () => {
    const subject = await makeSubject();
    const accepted = await Application.create({ student: fx.student._id, subject: subject._id, slot: 1 });
    expect((await teacher.post(`/api/teacher/applications/${accepted._id}/accept`, {})).status).toBe(200);
    const [yes] = await notificationsOf(fx.studentUser, "application_accepted");
    expect(yes.link).toBe("/etudiant/projet");

    const other = await makeSubject();
    const refused = await Application.create({ student: fx.studentWithoutAccount._id, subject: other._id, slot: 1 });
    await teacher.post(`/api/teacher/applications/${refused._id}/refuse`, {});
    // that student has no account: nobody to notify, and nothing fails
    expect(await Notification.countDocuments({ type: "application_refused" })).toBe(0);
  });

  it("does not notify an account that is not active, and does not fail", async () => {
    await User.updateOne({ _id: fx.teacherUser._id }, { $set: { status: "disabled" } });
    const subject = await makeSubject();
    const res = await student.post("/api/student/applications", { subjectId: String(subject._id) });
    expect(res.status).toBe(201);
    expect(await Notification.countDocuments({})).toBe(0);
  });
});

describe("Document events", () => {
  it("follows the dossier from the authorization to the complete dossier", async () => {
    const assignment = await makeAssignment();

    // The authorization: the student is told he can deposit
    await teacherUpload(assignment);
    const [authorization] = await notificationsOf(fx.studentUser, "document_authorization");
    expect(authorization.message).toContain("Vous pouvez maintenant déposer");
    expect(authorization.link).toBe("/etudiant/documents");

    // The thesis: the supervisor is told, the dossier is not complete yet
    await studentUpload("final_thesis");
    const [deposit] = await notificationsOf(fx.teacherUser, "document_deposited");
    expect(deposit.message).toBe("Student1 Test a déposé : Mémoire final.");
    expect(await notificationsOf(fx.admin, "dossier_complete")).toHaveLength(0);

    // The plagiarism report completes it: the administration is told, once
    await studentUpload("plagiarism_report");
    const [complete] = await notificationsOf(fx.admin, "dossier_complete");
    expect(complete.message).toContain("Student1 Test");
    expect(complete.link).toBe("/admin/dossiers");

    // A replacement notifies the supervisor, but the administration is NOT told again
    await studentUpload("final_thesis", "second version");
    expect(await notificationsOf(fx.teacherUser, "document_deposited")).toHaveLength(3);
    expect(await notificationsOf(fx.admin, "dossier_complete")).toHaveLength(1);
  });

  it("tells the student and the supervisor when an administrator removes a document", async () => {
    const assignment = await makeAssignment();
    await teacherUpload(assignment);
    await studentUpload("final_thesis");
    const thesis = await DocumentFile.findOne({ type: "final_thesis" });

    await admin.delete(`/api/admin/documents/${thesis._id}`, { comment: "Fichier déposé par erreur." });

    const [forStudent] = await notificationsOf(fx.studentUser, "document_removed");
    const [forTeacher] = await notificationsOf(fx.teacherUser, "document_removed");
    expect(forStudent.message).toContain("Mémoire final");
    expect(forStudent.link).toBe("/etudiant/documents");
    expect(forTeacher.link).toBe("/enseignant/documents");
    expect(JSON.stringify([forStudent, forTeacher])).not.toContain("par erreur");
  });

  it("never lets a notification failure break the deposit", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Notification, "insertMany").mockRejectedValue(new Error("database down"));
    const assignment = await makeAssignment();

    const res = await teacherUpload(assignment);
    expect(res.status).toBe(201);
    expect(await DocumentFile.countDocuments({ type: "defense_authorization" })).toBe(1);
    // and the file was kept (it was not removed as an "orphan")
    const files = (await fs.readdir(env.UPLOAD_DIR, { recursive: true })).filter((name) => name.endsWith(".pdf"));
    expect(files).toHaveLength(1);
  });
});