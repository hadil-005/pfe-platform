// =====================================================
// backend/tests/defenseLifecycle.test.js
// After the defense: marking it completed, the defense report (who may
// deposit it, when, secure upload, versions, who may read it), archiving
// (everything becomes read-only), the archive list, the flags of the views.
// "Today" defenses are used: scheduling on today's date is allowed.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import fs from "node:fs/promises";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import {
  Student, Subject, Application, Assignment, Teacher, Room, TimeSlot, Defense,
  DocumentFile, Notification, AuditLog,
} from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import { resolveStoredPath } from "../src/services/fileStorage.service.js";
import { isDossierComplete } from "../src/services/dossier.service.js";
import {
  resetDatabase, createFixtures, createTeacherAccount, loginAs, withSession, ORIGIN,
} from "./helpers.js";

const BASE = "/api/admin/defenses";
const REPORT = (id) => `/api/defenses/${id}/report`;
const TYPES = ["defense_authorization", "final_thesis", "plagiarism_report"];

let fx;
let admin;
let ctx;
let counter = 0;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));

  const jury = await Teacher.create(
    Array.from({ length: 6 }, (_, index) => ({
      teacherNumber: `J${index + 1}`, firstName: `Jury${index + 1}`, lastName: "Test",
      email: `jury${index + 1}@test.local`, department: "Informatique",
      canBeJuryMember: true, canBeJuryPresident: true,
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
const iso = (days) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const makePdf = (label = "") =>
  Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% ${label}\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`, "latin1");
const attach = (req, buffer) => req.attach("file", buffer, { filename: "pv.pdf", contentType: "application/pdf" });
const binary = (res, callback) => {
  res.setEncoding("binary");
  res.data = "";
  res.on("data", (chunk) => { res.data += chunk; });
  res.on("end", () => callback(null, Buffer.from(res.data, "binary")));
};
const download = (session, id) => session.get(`/api/documents/${id}/download`).buffer(true).parse(binary);
const sessionFor = async (teacherRecord) =>
  withSession(await loginAs((await createTeacherAccount(teacherRecord)).email));

async function makeAssignment({ studentRecord = fx.student, teacherId = fx.teacher._id } = {}) {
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
  for (const type of TYPES) {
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

// Schedules a defense on a given day (today by default: the defense "takes place" today)
const schedule = (assignment, overrides = {}) =>
  admin.post(BASE, {
    assignmentId: String(assignment._id), date: iso(0),
    timeSlotId: String(ctx.slot1._id), roomId: String(ctx.room1._id),
    jury: ctx.jury.slice(0, 3).map((teacher) => String(teacher._id)),
    presidentId: String(ctx.jury[0]._id), ...overrides,
  });

// A defense of Student1 today, with the jury president ctx.jury[0]
async function todayDefense() {
  const assignment = await makeAssignment();
  const created = (await schedule(assignment)).body.defense;
  return { assignment, defense: created };
}

describe("Marking a defense as completed", () => {
  it("marks a defense whose date has arrived, once", async () => {
    const { defense } = await todayDefense();
    expect(defense).toMatchObject({ canMarkCompleted: true, canDepositReport: true, canArchive: false });

    const res = await admin.post(`${BASE}/${defense.id}/complete`, {});
    expect(res.status).toBe(200);
    expect(res.body.defense).toMatchObject({ status: "completed", canMarkCompleted: false, canDepositReport: true });

    const stored = await Defense.findById(defense.id);
    expect(stored.completedAt).toBeTruthy();
    expect(String(stored.completedBy)).toBe(String(fx.admin._id));
    expect((await admin.post(`${BASE}/${defense.id}/complete`, {})).status).toBe(409); // twice
  });

  it("refuses a defense that has not taken place yet, a cancelled one, and bad identifiers", async () => {
    const assignment = await makeAssignment();
    const future = (await schedule(assignment, { date: iso(30) })).body.defense;
    expect(future).toMatchObject({ canMarkCompleted: false, canDepositReport: false });

    const res = await admin.post(`${BASE}/${future.id}/complete`, {});
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/not taken place yet/i);

    await admin.post(`${BASE}/${future.id}/cancel`, {});
    expect((await admin.post(`${BASE}/${future.id}/complete`, {})).status).toBe(409);
    expect((await admin.post(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa/complete`, {})).status).toBe(404);
    expect((await admin.post(`${BASE}/not-an-id/complete`, {})).status).toBe(400);
  });

  it("is reserved to administrators", async () => {
    const { defense } = await todayDefense();
    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await request(app).post(`${BASE}/${defense.id}/complete`).set("Origin", ORIGIN)).status).toBe(401);
    expect((await teacher.post(`${BASE}/${defense.id}/complete`, {})).status).toBe(403);
    expect((await student.post(`${BASE}/${defense.id}/complete`, {})).status).toBe(403);
    expect((await Defense.findById(defense.id)).status).toBe("scheduled");
  });
});

describe("Depositing the defense report", () => {
  it("is reserved to the president of the jury and to administrators", async () => {
    const { defense } = await todayDefense();
    const url = REPORT(defense.id);

    expect((await request(app).post(url).set("Origin", ORIGIN)).status).toBe(401);
    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await attach(student.post(url), makePdf())).status).toBe(403);

    const supervisor = withSession(await loginAs(fx.teacherUser.email));
    const member = await sessionFor(ctx.jury[1]);
    const outsider = await sessionFor(fx.teacherWithoutAccount);
    for (const session of [supervisor, member, outsider]) {
      expect((await attach(session.post(url), makePdf())).status).toBe(404); // not the president
    }
    expect((await attach(admin.post("/api/defenses/aaaaaaaaaaaaaaaaaaaaaaaa/report"), makePdf())).status).toBe(404);
    expect((await attach(admin.post("/api/defenses/not-an-id/report"), makePdf())).status).toBe(400);
    expect(await DocumentFile.countDocuments({ type: "defense_report" })).toBe(0);
  });

  it("is refused before the date of the defense", async () => {
    const assignment = await makeAssignment();
    const future = (await schedule(assignment, { date: iso(30) })).body.defense;
    const res = await attach(admin.post(REPORT(future.id)), makePdf());
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/not taken place yet/i);
    expect(await DocumentFile.countDocuments({ type: "defense_report" })).toBe(0);
  });

  it("lets the president deposit it: the defense becomes completed AND report deposited", async () => {
    const { assignment, defense } = await todayDefense();
    const president = await sessionFor(ctx.jury[0]);

    const res = await attach(president.post(REPORT(defense.id)), makePdf("pv"));
    expect(res.status).toBe(201);
    expect(res.body.report).toEqual({ id: expect.any(String), currentVersion: 1 });

    const document = await DocumentFile.findOne({ type: "defense_report" });
    console.log("DOCUMENT ID:", String(document?._id));
console.log("ID LENGTH:", String(document?._id).length);
console.log(
  "ID VALID:",
  /^[a-f0-9]{24}$/i.test(String(document?._id))
);
    expect(String(document.defense)).toBe(defense.id);
    expect(String(document.assignment)).toBe(String(assignment._id));
    expect(document.versions[0].originalFileName).toBe("pv.pdf");

    const stored = await Defense.findById(defense.id);
    expect(stored.status).toBe("report_deposited");
    expect(String(stored.reportDocument)).toBe(String(document._id));
    expect(stored.reportVersion).toBe(1);
    expect(stored.reportDepositedAt).toBeTruthy();
    expect(stored.completedAt).toBeTruthy(); // completed on the way
    expect(String(stored.completedBy)).toBe(String(document.versions[0].uploadedBy));

    const view = (await admin.get(`${BASE}/${defense.id}`)).body.defense;
    expect(view).toMatchObject({
      status: "report_deposited", report: { id: String(document._id), currentVersion: 1 },
      canArchive: true, canMarkCompleted: false,
    });
  });

  it("lets an administrator deposit it too, after marking the defense completed", async () => {
    const { defense } = await todayDefense();
    await admin.post(`${BASE}/${defense.id}/complete`, {});
    expect((await attach(admin.post(REPORT(defense.id)), makePdf())).status).toBe(201);

    const stored = await Defense.findById(defense.id);
    expect(stored.status).toBe("report_deposited");
    expect(String(stored.completedBy)).toBe(String(fx.admin._id));
    const document = await DocumentFile.findOne({ type: "defense_report" });
    expect(String(document.versions[0].uploadedBy)).toBe(String(fx.admin._id));
  });

  it("keeps every version when the report is replaced", async () => {
    const { defense } = await todayDefense();
    await attach(admin.post(REPORT(defense.id)), makePdf("first"));
    const res = await attach(admin.post(REPORT(defense.id)), makePdf("second"));
    expect(res.body.report.currentVersion).toBe(2);

    const document = await DocumentFile.findOne({ type: "defense_report" });
    expect(document.versions).toHaveLength(2);
    for (const version of document.versions) {
      await expect(fs.access(resolveStoredPath(version.storedFileName))).resolves.toBeUndefined();
    }
    const stored = await Defense.findById(defense.id);
    expect(stored.reportVersion).toBe(2);
    expect(stored.status).toBe("report_deposited");
  });

  it("goes through the secure upload: a fake PDF is refused and nothing changes", async () => {
    const { defense } = await todayDefense();
    const res = await attach(admin.post(REPORT(defense.id)), Buffer.from("just text"));
    expect(res.status).toBe(415);
    expect((await Defense.findById(defense.id)).status).toBe("scheduled");
    expect(await DocumentFile.countDocuments({ type: "defense_report" })).toBe(0);

    const log = await AuditLog.findOne({ action: "document.upload", outcome: "failure" }).lean();
    expect(log.details).toMatchObject({ type: "defense_report", reason: "unsupported_type" });
  });

  it("refuses a cancelled defense", async () => {
    const { defense } = await todayDefense();
    await admin.post(`${BASE}/${defense.id}/cancel`, {});
    expect((await attach(admin.post(REPORT(defense.id)), makePdf())).status).toBe(404);
  });

  it("does not change the three mandatory documents of the dossier", async () => {
    const { assignment, defense } = await todayDefense();
    await attach(admin.post(REPORT(defense.id)), makePdf());

    expect(await isDossierComplete(assignment._id)).toBe(true);
    const row = (await admin.get("/api/admin/dossiers")).body.items[0];
    expect(Object.keys(row.documents)).toEqual(TYPES);
    expect(row.complete).toBe(true);
  });

  it("can be read by the administration, the supervisor and the jury, never by the student", async () => {
    const { defense } = await todayDefense();
    const president = await sessionFor(ctx.jury[0]);
    const pdf = makePdf("pv");
    await attach(president.post(REPORT(defense.id)), pdf);
    const document = await DocumentFile.findOne({ type: "defense_report" });

    const supervisor = withSession(await loginAs(fx.teacherUser.email));
    const student = withSession(await loginAs(fx.studentUser.email));
    for (const session of [admin, supervisor, president]) {
      const res = await download(session, document._id);
      expect(res.status).toBe(200);
      expect(res.body.equals(pdf)).toBe(true);
    }
    expect((await download(student, document._id)).status).toBe(404);

    const studentView = await student.get("/api/student/defense");
    expect(JSON.stringify(studentView.body)).not.toContain(String(document._id));
  });

  it("tells the others, not the person who deposited it", async () => {
    const { defense } = await todayDefense();
    const president = await sessionFor(ctx.jury[0]);
    await attach(president.post(REPORT(defense.id)), makePdf());

    expect(await Notification.countDocuments({ user: fx.admin._id, type: "defense_report" })).toBe(1);
    expect(await Notification.countDocuments({ user: fx.teacherUser._id, type: "defense_report" })).toBe(1);
    expect(await Notification.countDocuments({ user: fx.studentUser._id, type: "defense_report" })).toBe(0);

    // An administrator depositing a new version is not notified of his own action
    await attach(admin.post(REPORT(defense.id)), makePdf("again"));
    expect(await Notification.countDocuments({ user: fx.admin._id, type: "defense_report" })).toBe(1);
  });

  it("records the deposit in the audit log", async () => {
    const { defense } = await todayDefense();
    await attach(admin.post(REPORT(defense.id)), makePdf());
    const log = await AuditLog.findOne({ action: "defense.report_deposit" }).lean();
    expect(log.outcome).toBe("success");
    expect(String(log.actor)).toBe(String(fx.admin._id));
    expect(log.details).toMatchObject({ replaced: false, version: 1 });
  });
});

describe("Archiving", () => {
  async function reportedDefense() {
    const made = await todayDefense();
    await attach(admin.post(REPORT(made.defense.id)), makePdf("pv"));
    return made;
  }

  it("archives only a defense whose report is deposited, once", async () => {
    const { defense } = await todayDefense();
    expect((await admin.post(`${BASE}/${defense.id}/archive`, {})).status).toBe(409); // scheduled
    await admin.post(`${BASE}/${defense.id}/complete`, {});
    expect((await admin.post(`${BASE}/${defense.id}/archive`, {})).status).toBe(409); // completed only

    await attach(admin.post(REPORT(defense.id)), makePdf());
    const res = await admin.post(`${BASE}/${defense.id}/archive`, {});
    expect(res.status).toBe(200);
    expect(res.body.defense).toMatchObject({ archived: true, canArchive: false, canDepositReport: false });

    const stored = await Defense.findById(defense.id);
    expect(stored.archivedAt).toBeTruthy();
    expect(String(stored.archivedBy)).toBe(String(fx.admin._id));
    const again = await admin.post(`${BASE}/${defense.id}/archive`, {});
    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/already archived/i);
  });

  it("is reserved to administrators, and refuses unknown and malformed identifiers", async () => {
    const { defense } = await reportedDefense();
    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await teacher.post(`${BASE}/${defense.id}/archive`, {})).status).toBe(403);
    expect((await student.post(`${BASE}/${defense.id}/archive`, {})).status).toBe(403);
    expect((await admin.post(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa/archive`, {})).status).toBe(404);
    expect((await admin.post(`${BASE}/not-an-id/archive`, {})).status).toBe(400);
    expect((await Defense.findById(defense.id)).archivedAt).toBeUndefined();
  });

  it("makes the whole dossier read-only", async () => {
    const { defense } = await reportedDefense();
    const document = await DocumentFile.findOne({ type: "defense_report" });
    await admin.post(`${BASE}/${defense.id}/archive`, {});

    // The report can no longer be replaced
    const replace = await attach(admin.post(REPORT(defense.id)), makePdf("late"));
    expect(replace.status).toBe(409);
    expect(replace.body.message).toMatch(/archived/i);
    // The defense can no longer be cancelled or modified
    expect((await admin.post(`${BASE}/${defense.id}/cancel`, {})).status).toBe(409);
    expect((await admin.patch(`${BASE}/${defense.id}`, { adminNotes: "x" })).status).toBe(409);
    // The documents cannot be replaced or deleted
    const student = withSession(await loginAs(fx.studentUser.email));
    const thesis = await attach(student.post("/api/student/dossier/final_thesis"), makePdf());
    expect(thesis.status).toBe(409);
    const del = await admin
  .delete(`/api/admin/documents/${document._id}`)
  .send({ comment: "Motif valable ici, merci." });
expect(del.status, JSON.stringify(del.body)).toBe(409);
    expect(await DocumentFile.countDocuments({})).toBe(4);
  });

  it("tells the student and the supervisor", async () => {
    const { defense } = await reportedDefense();
    await admin.post(`${BASE}/${defense.id}/archive`, {});
    const forStudent = await Notification.find({ user: fx.studentUser._id, type: "defense_archived" }).lean();
    expect(forStudent).toHaveLength(1);
    expect(forStudent[0].link).toBe("/etudiant/soutenance");
    expect(await Notification.countDocuments({ user: fx.teacherUser._id, type: "defense_archived" })).toBe(1);
    expect((await AuditLog.findOne({ action: "defense.archive", outcome: "success" }).lean()).resourceId)
      .toBe(defense.id);
  });
});

describe("The archive list", () => {
  it("lists only archived dossiers with their four documents", async () => {
    const [a, b] = [await makeAssignment(), await makeAssignment({ studentRecord: fx.studentWithoutAccount, teacherId: fx.teacherWithoutAccount._id })];
    const first = (await schedule(a)).body.defense;
    await schedule(b, {
      roomId: String(ctx.room2._id), jury: ctx.jury.slice(3, 6).map((t) => String(t._id)), presidentId: String(ctx.jury[3]._id),
    });
    await attach(admin.post(REPORT(first.id)), makePdf());
    await admin.post(`${BASE}/${first.id}/archive`, {});

    const res = await admin.get("/api/admin/archive");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    const item = res.body.items[0];
    expect(Object.keys(item).sort()).toEqual([
      "archivedAt", "defenseDate", "documents", "id", "jury", "student", "subject", "supervisor",
    ]);
    expect(Object.keys(item.documents)).toEqual([...TYPES, "defense_report"]);
    for (const type of [...TYPES, "defense_report"]) {
      expect(item.documents[type]).toEqual({ id: expect.any(String), currentVersion: 1 });
    }
    expect(item.supervisor).toBe("Teacher1 Test");
  });

  it("searches, and refuses visitors, other roles and invalid parameters", async () => {
    const { defense } = await todayDefense();
    await attach(admin.post(REPORT(defense.id)), makePdf());
    await admin.post(`${BASE}/${defense.id}/archive`, {});

    expect((await admin.get("/api/admin/archive?q=Student1")).body.total).toBe(1);
    expect((await admin.get("/api/admin/archive?q=introuvable")).body.total).toBe(0);
    expect((await admin.get("/api/admin/archive?q=(.*")).body.total).toBe(0);

    expect((await request(app).get("/api/admin/archive").set("Origin", ORIGIN)).status).toBe(401);
    const teacher = withSession(await loginAs(fx.teacherUser.email));
    expect((await teacher.get("/api/admin/archive")).status).toBe(403);
    for (const params of ["limit=101", "page=0", "foo=1"]) {
      expect((await admin.get(`/api/admin/archive?${params}`)).status).toBe(400);
    }
  });
});

describe("What each person can do (flags of the views)", () => {
  it("lets only the president deposit the report from the teacher's page", async () => {
    await todayDefense();
    const supervisor = withSession(await loginAs(fx.teacherUser.email));
    const president = await sessionFor(ctx.jury[0]);
    const member = await sessionFor(ctx.jury[1]);

    expect((await supervisor.get("/api/teacher/defenses")).body.items[0].canDepositReport).toBe(false);
    expect((await member.get("/api/teacher/defenses")).body.items[0].canDepositReport).toBe(false);
    const presidentView = (await president.get("/api/teacher/defenses")).body.items[0];
    expect(presidentView).toMatchObject({ canDepositReport: true, report: null });
  });

  it("shows the report to the supervisor and the jury once deposited, and 'archived' to the student", async () => {
    const { defense } = await todayDefense();
    await attach(admin.post(REPORT(defense.id)), makePdf());
    const supervisor = withSession(await loginAs(fx.teacherUser.email));
    expect((await supervisor.get("/api/teacher/defenses")).body.items[0].report).toMatchObject({ currentVersion: 1 });

    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await student.get("/api/student/defense")).body.defense).toMatchObject({ status: "report_deposited", archived: false });
    await admin.post(`${BASE}/${defense.id}/archive`, {});
    expect((await student.get("/api/student/defense")).body.defense.archived).toBe(true);
  });
});