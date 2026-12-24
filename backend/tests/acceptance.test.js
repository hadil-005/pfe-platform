// =====================================================
// backend/tests/acceptance.test.js
// ACCEPTANCE TEST: the complete life of the PFE process, from the
// institution's lists to the archived dossier, through the REAL application,
// in the order of the specification (sections 3.1 to 3.9).
// The steps build on each other: read it as a story.
// =====================================================

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import request from "supertest";
import fs from "node:fs/promises";

vi.mock("../src/utils/mailer.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
}));

import { sendMail } from "../src/utils/mailer.js";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import {
  Student, Teacher, User, Subject, Application, Assignment, DocumentFile, Defense, Notification,
} from "../src/models/index.js";
import { planImport, applyImport } from "../src/services/importRecords.service.js";
import { createAdminAccount } from "../src/services/adminBootstrap.service.js";
import { resetDatabase, loginAs, withSession, ORIGIN } from "./helpers.js";
import { makePdf, attach, studentUpload, teacherUpload, download, iso, VALID_SUBJECT } from "./security/world.js";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// ---------- The cast ----------
const PASSWORD = "Acceptance-Pass-2027!";
const ADMIN_EMAIL = "direction@univ.test";

const STUDENTS = [
  "numero;prenom;nom;email;formation;specialite;groupe",
  "E1;Amel;Bensalem;amel@etu.test;Master 2;Génie logiciel;G1",
  "E2;Yacine;Merabet;yacine@etu.test;Master 2;Génie logiciel;G1",
  "E3;Sara;Ziane;sara@etu.test;Master 2;Réseaux;G2",
].join("\n");

// P1 supervises; P2, P3, P4 form the jury (P2 may preside)
const TEACHERS = [
  "numero;prenom;nom;email;departement;grade;membre_jury;president_jury",
  "P1;Karim;Benali;karim@univ.test;Informatique;Professeur;oui;oui",
  "P2;Samira;Haddad;samira@univ.test;Informatique;Professeur;oui;oui",
  "P3;Omar;Khelifi;omar@univ.test;Informatique;MCA;oui;non",
  "P4;Nadia;Boudiaf;nadia@univ.test;Informatique;MCB;oui;non",
].join("\n");

const SUBJECTS = {
  fraud: { ...VALID_SUBJECT, title: "Détection de fraude bancaire par apprentissage automatique", technologies: ["Python", "scikit-learn"] },
  mobile: { ...VALID_SUBJECT, title: "Application mobile de suivi médical", technologies: ["Kotlin", "Firebase"] },
  vote: { ...VALID_SUBJECT, title: "Plateforme de vote électronique", technologies: ["Java", "PostgreSQL"] },
};

const ctx = {};
const binary = (res, callback) => {
  res.setEncoding("binary");
  res.data = "";
  res.on("data", (chunk) => { res.data += chunk; });
  res.on("end", () => callback(null, Buffer.from(res.data, "binary")));
};
const login = async (email) => withSession(await loginAs(email, PASSWORD));
const userOf = (email) => User.findOne({ email });

async function activate(email) {
  sendMail.mockClear();
  const asked = await request(app).post("/api/auth/request-activation").set("Origin", ORIGIN).send({ email });
  expect(asked.status, `request-activation ${email}`).toBeLessThan(300);
  const token = sendMail.mock.calls.at(-1)[0].text.match(/token=([A-Za-z0-9_-]+)/)[1];
  const done = await request(app).post("/api/auth/activate").set("Origin", ORIGIN).send({ token, password: PASSWORD });
  expect(done.status, `activate ${email}`).toBe(200);
}

beforeAll(async () => { await connectDatabase(); await resetDatabase(); });
afterAll(async () => {
  if (env.UPLOAD_DIR.includes("pfe-test-uploads")) await fs.rm(env.UPLOAD_DIR, { recursive: true, force: true });
  await disconnectDatabase();
});

describe("3.1 Accounts and data", () => {
  it("loads the institution's lists, and creates the first administrator", async () => {
    const plan = await planImport({ students: STUDENTS, teachers: TEACHERS });
    expect(plan.errorCount).toBe(0);
    const done = await applyImport(plan);
    expect(done.students.created).toBe(3);
    expect(done.teachers.created).toBe(4);
    await createAdminAccount({ email: ADMIN_EMAIL, password: PASSWORD });
  });

  it("creates the accounts from the existing records only, once (no duplicates)", async () => {
    ctx.admin = await login(ADMIN_EMAIL);
    const first = await ctx.admin.post("/api/admin/accounts/provision", {});
    expect(first.body.created).toMatchObject({ students: 3, teachers: 4 });
    expect((await ctx.admin.post("/api/admin/accounts/provision", {})).body.created).toMatchObject({ students: 0, teachers: 0 });
    expect(await User.countDocuments({ status: "pending" })).toBe(7);

    const amel = await userOf("amel@etu.test");
    expect(String(amel.student)).toBe(String((await Student.findOne({ studentNumber: "E1" }))._id));
  });

  it("lets everybody activate his own account with a single-use link, then log in", async () => {
    for (const email of ["karim@univ.test", "samira@univ.test", "omar@univ.test", "nadia@univ.test", "amel@etu.test", "yacine@etu.test"]) {
      await activate(email);
    }
    // Sara never activates her account: she stays "pending" (used by the dashboard at the end)
    ctx.t1 = await login("karim@univ.test");
    ctx.t2 = await login("samira@univ.test");
    ctx.t3 = await login("omar@univ.test");
    ctx.t4 = await login("nadia@univ.test");
    ctx.s1 = await login("amel@etu.test");
    ctx.s2 = await login("yacine@etu.test");
    expect((await ctx.t1.get("/api/auth/me")).body.user.role).toBe("teacher");
  });

  it("shows every profile only its own space", async () => {
    expect((await ctx.s1.get("/api/admin/dashboard")).status).toBe(403);
    expect((await ctx.t1.get("/api/admin/users")).status).toBe(403);
    expect((await ctx.admin.get("/api/teacher/subjects")).status).toBe(403);
    expect((await ctx.t1.get("/api/student/catalogue")).status).toBe(403);
  });
});

describe("3.2 Proposal and validation of subjects", () => {
  it("lets a teacher propose up to three subjects, not four", async () => {
    ctx.subjects = {};
    for (const [key, body] of Object.entries(SUBJECTS)) {
      const res = await ctx.t1.post("/api/teacher/subjects", body);
      expect(res.status, key).toBe(201);
      ctx.subjects[key] = res.body.subject.id;
    }
    const fourth = await ctx.t1.post("/api/teacher/subjects", { ...VALID_SUBJECT, title: "Un quatrième sujet de trop" });
    expect(fourth.status).toBeGreaterThanOrEqual(400);
    expect(fourth.status).toBeLessThan(500);
    expect(await Subject.countDocuments({})).toBe(3);
  });

  it("keeps subjects invisible to students until the administrator validates them", async () => {
    for (const id of Object.values(ctx.subjects)) {
      expect((await ctx.t1.post(`/api/teacher/subjects/${id}/submit`)).status).toBe(200);
    }
    expect((await ctx.s1.get("/api/student/catalogue")).body.items).toHaveLength(0);
    expect((await ctx.s1.get(`/api/student/catalogue/${ctx.subjects.fraud}`)).status).toBe(404);
  });

  it("lets the administrator validate, ask for changes, or refuse with a reason", async () => {
    const { fraud, mobile, vote } = ctx.subjects;
    const act = (id, action, body = {}) => ctx.admin.post(`/api/admin/subjects/${id}/${action}`, body);

    await act(fraud, "start-review");
    expect((await act(fraud, "validate")).status).toBe(200);

    await act(mobile, "start-review");
    expect((await act(mobile, "request-changes", { comment: "Merci de préciser les objectifs mesurables du projet." })).status).toBe(200);
    expect((await Subject.findById(mobile)).status).toBe("to_modify");
    expect((await ctx.t1.patch(`/api/teacher/subjects/${mobile}`, { objectives: "Objectifs précisés : trois indicateurs mesurables." })).status).toBe(200);
    expect((await ctx.t1.post(`/api/teacher/subjects/${mobile}/submit`)).status).toBe(200);
    await act(mobile, "start-review");
    expect((await act(mobile, "validate")).status).toBe(200);

    await act(vote, "start-review");
    expect((await act(vote, "refuse", {})).status).toBe(400); // the reason is compulsory
    expect((await act(vote, "refuse", { comment: "Le sujet ne correspond pas au niveau Master 2 demandé." })).status).toBe(200);

    const statuses = Object.fromEntries(await Promise.all(
      Object.entries(ctx.subjects).map(async ([key, id]) => [key, (await Subject.findById(id)).status])
    ));
    expect(statuses).toEqual({ fraud: "validated", mobile: "validated", vote: "refused" });
  });
});

describe("3.3 Consultation and applications", () => {
  it("publishes only the validated subjects, and lets students search them", async () => {
    const all = (await ctx.s1.get("/api/student/catalogue")).body.items;
    expect(all).toHaveLength(2);
    const count = async (q) => (await ctx.s1.get(`/api/student/catalogue?q=${encodeURIComponent(q)}`)).body.items.length;
    expect(await count("fraude")).toBe(1);   // by title
    expect(await count("Kotlin")).toBe(1);   // by technology
    expect(await count("Karim")).toBe(2);    // by teacher
    expect(await count("introuvable")).toBe(0);
    expect((await ctx.s1.get(`/api/student/catalogue/${ctx.subjects.vote}`)).status).toBe(404); // refused
  });

  it("registers applications with a motivation, and tracks their state", async () => {
    const apply = (session, subjectId, motivation) => session.post("/api/student/applications", { subjectId, motivation });
    const a1 = await apply(ctx.s1, ctx.subjects.fraud, "Je souhaite travailler sur la détection de fraude.");
    const a2 = await apply(ctx.s2, ctx.subjects.fraud, "Ce sujet correspond à mon parcours.");
    const a3 = await apply(ctx.s2, ctx.subjects.mobile, "Mon deuxième choix.");
    expect([a1.status, a2.status, a3.status]).toEqual([201, 201, 201]);
    ctx.apps = { s1fraud: a1.body.application.id, s2fraud: a2.body.application.id, s2mobile: a3.body.application.id };

    const mine = (await ctx.s2.get("/api/student/applications")).body.items;
    expect(mine).toHaveLength(2);
    expect(mine.every((item) => item.status === "pending")).toBe(true);
  });

  it("refuses the applications the rules forbid", async () => {
    expect((await ctx.s1.post("/api/student/applications", { subjectId: ctx.subjects.fraud })).status).toBe(409); // twice
    expect((await ctx.s1.post("/api/student/applications", { subjectId: ctx.subjects.vote })).status).toBe(404);  // refused subject
  });
});

describe("3.4 Applications and assignment of students", () => {
  it("shows the teacher the applications of his subjects, filtered by status", async () => {
    const forFraud = (await ctx.t1.get(`/api/teacher/applications?subject=${ctx.subjects.fraud}`)).body.items;
    expect(forFraud).toHaveLength(2);
    expect((await ctx.t1.get("/api/teacher/applications?status=pending")).body.items).toHaveLength(3);
    expect((await ctx.t1.get("/api/teacher/applications?status=accepted")).body.items).toHaveLength(0);
    expect((await ctx.t2.get("/api/teacher/applications")).body.items).toHaveLength(0); // another teacher sees nothing
  });

  it("assigns a student to a subject; a full subject refuses a second one", async () => {
    expect((await ctx.t1.post(`/api/teacher/applications/${ctx.apps.s1fraud}/accept`, {})).status).toBe(200);
    expect((await ctx.t1.post(`/api/teacher/applications/${ctx.apps.s2fraud}/accept`, {})).status).toBe(409); // one place only
    expect((await ctx.t1.post(`/api/teacher/applications/${ctx.apps.s2mobile}/accept`, {})).status).toBe(200);

    // the student's other pending application is withdrawn by the platform
    expect((await Application.findById(ctx.apps.s2fraud)).status).toBe("withdrawn");
    expect(await Assignment.countDocuments({ status: "active" })).toBe(2);
  });

  it("informs the students and shows them their project and their supervisor", async () => {
    for (const session of [ctx.s1, ctx.s2]) {
      expect((await session.get("/api/student/assignment")).body.assignment).toBeTruthy();
    }
    const amel = await userOf("amel@etu.test");
    expect(await Notification.countDocuments({ user: amel._id })).toBeGreaterThan(0);
    expect((await ctx.s1.post("/api/student/applications", { subjectId: ctx.subjects.mobile })).status).toBe(409); // already assigned
  });
});

describe("3.5 Follow-up of the assignments by the administration", () => {
  it("tells who is assigned and who is not, and checks the consistency", async () => {
    const report = await ctx.admin.get("/api/admin/assignments");
    expect(report.status).toBe(200);
    expect(report.body.summary).toMatchObject({ assigned: 2, unassigned: 1 });
    expect((await ctx.admin.get("/api/admin/assignments/consistency")).status).toBe(200);
  });

  it("exports the summary to Excel and to PDF", async () => {
    const xlsx = await ctx.admin.get("/api/admin/assignments/export?format=xlsx").buffer(true).parse(binary);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers["content-type"]).toContain("spreadsheetml");
    expect(xlsx.body.subarray(0, 2).toString()).toBe("PK"); // an .xlsx file is a zip archive

    const pdf = await ctx.admin.get("/api/admin/assignments/export?format=pdf").buffer(true).parse(binary);
    expect(pdf.status).toBe(200);
    expect(pdf.body.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.headers["content-disposition"]).toMatch(/^attachment/);
  });
});

describe("3.6 Documents of the PFE", () => {
  async function assignmentOf(number) {
    const student = await Student.findOne({ studentNumber: number });
    return Assignment.findOne({ student: student._id, status: "active" });
  }

  it("makes the teacher deposit the authorization first, then the student his two documents", async () => {
    ctx.a1 = await assignmentOf("E1");
    ctx.a2 = await assignmentOf("E2");

    expect((await studentUpload(ctx.s1, "final_thesis")).status).toBe(409); // too early
    expect((await teacherUpload(ctx.t1, ctx.a1)).status).toBe(201);
    expect((await studentUpload(ctx.s1, "final_thesis", makePdf("thesis v1"))).status).toBe(201);
    expect((await studentUpload(ctx.s1, "plagiarism_report")).status).toBe(201);
  });

  it("keeps the date, the author and the history of replacements of each document", async () => {
    expect((await studentUpload(ctx.s1, "final_thesis", makePdf("thesis v2"))).status).toBe(201);
    const thesis = await DocumentFile.findOne({ assignment: ctx.a1._id, type: "final_thesis" });
    expect(thesis.versions).toHaveLength(2);
    expect(thesis.versions.every((version) => version.uploadedBy)).toBe(true);
    expect(String(thesis.student)).toBe(String(ctx.a1.student));
    expect(String(thesis.supervisor)).toBe(String(ctx.a1.teacher));
  });

  it("tells the administration which dossiers are complete, and why the others are not", async () => {
    const rows = (await ctx.admin.get("/api/admin/dossiers")).body.items;
    expect(rows).toHaveLength(2);
    const complete = rows.filter((row) => row.complete);
    expect(complete).toHaveLength(1);
    const incomplete = rows.find((row) => !row.complete);
    expect(Object.keys(incomplete.documents)).toHaveLength(3); // the state of each of the 3 documents
  });
});

describe("3.7 Scheduling of the defenses", () => {
  const schedule = (assignment, overrides = {}) =>
    ctx.admin.post("/api/admin/defenses", {
      assignmentId: String(assignment._id), date: iso(0),
      timeSlotId: String(ctx.slot1._id), roomId: String(ctx.room1._id),
      jury: ctx.jury.map((teacher) => String(teacher._id)), presidentId: String(ctx.jury[0]._id),
      adminNotes: "Soutenance de test", ...overrides,
    });

  it("lets the administrator manage rooms, time slots and the teachers who may sit on a jury", async () => {
    ctx.room1 = (await ctx.admin.post("/api/admin/rooms", { name: "Salle A1", building: "Bloc A", capacity: 40 })).body.room;
    ctx.room2 = (await ctx.admin.post("/api/admin/rooms", { name: "Salle A2" })).body.room;
    ctx.slot1 = (await ctx.admin.post("/api/admin/time-slots", { label: "Matin 1", startTime: "08:30", endTime: "09:30" })).body.timeSlot;
    ctx.slot2 = (await ctx.admin.post("/api/admin/time-slots", { label: "Matin 2", startTime: "09:30", endTime: "10:30" })).body.timeSlot;
    // two slots may not overlap
    expect((await ctx.admin.post("/api/admin/time-slots", { label: "Chevauche", startTime: "09:00", endTime: "10:00" })).status).toBe(409);

    const resources = (await ctx.admin.get("/api/admin/defense-resources")).body;
    expect(resources.juryTeachers).toHaveLength(4);
    expect(resources.juryTeachers.filter((teacher) => teacher.canBePresident)).toHaveLength(2);

    const byNumber = async (number) => Teacher.findOne({ teacherNumber: number });
    ctx.jury = [await byNumber("P2"), await byNumber("P3"), await byNumber("P4")];
    ctx.president = ctx.jury[0];
  });

  it("refuses to schedule while the three documents are not all there", async () => {
    const res = await schedule(ctx.a2);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/incomplete/i);
  });

  it("schedules a defense once the dossier is complete: student, subject, supervisor, date, slot, room, jury of three, president", async () => {
    const res = await schedule(ctx.a1);
    expect(res.status).toBe(201);
    ctx.defense1 = res.body.defense;
    expect(ctx.defense1).toMatchObject({
      status: "scheduled", date: iso(0), room: { name: "Salle A1" }, timeSlot: { startTime: "08:30" },
      supervisor: "Karim Benali", adminNotes: "Soutenance de test",
    });
    expect(ctx.defense1.jury.map((member) => member.role)).toEqual(["president", "member", "member"]);
  });

  it("detects the conflicts of the room, of the jury and of the supervisor", async () => {
    // second student: complete his dossier first
    expect((await teacherUpload(ctx.t1, ctx.a2)).status).toBe(201);
    expect((await studentUpload(ctx.s2, "final_thesis")).status).toBe(201);
    expect((await studentUpload(ctx.s2, "plagiarism_report")).status).toBe(201);

    const sameMoment = await schedule(ctx.a2);
    expect(sameMoment.status).toBe(409);
    const kinds = sameMoment.body.details.map((item) => item.kind);
    expect(kinds).toContain("room");
    expect(kinds).toContain("teacher");

    // another room does not help: the jury and the supervisor are busy at that moment
    const otherRoom = await schedule(ctx.a2, { roomId: String(ctx.room2._id) });
    expect(otherRoom.status).toBe(409);
    expect(otherRoom.body.details.every((item) => item.kind === "teacher")).toBe(true);

    // the next slot is free
    ctx.defense2 = (await schedule(ctx.a2, { timeSlotId: String(ctx.slot2._id) })).body.defense;
    expect(ctx.defense2.status).toBe("scheduled");
  });

  it("notifies the student, the supervisor and the jury of the date, the time and the place", async () => {
    for (const email of ["amel@etu.test", "karim@univ.test", "samira@univ.test", "omar@univ.test", "nadia@univ.test"]) {
      const user = await userOf(email);
      expect(await Notification.countDocuments({ user: user._id, type: "defense_scheduled" }), email).toBeGreaterThanOrEqual(1);
    }
  });

  it("shows the defense to the people concerned, and to them only", async () => {
    const mine = (await ctx.s1.get("/api/student/defense")).body.defense;
    expect(mine).toMatchObject({ status: "scheduled", room: { name: "Salle A1" } });
    expect(JSON.stringify(mine)).not.toContain("Soutenance de test"); // the administrative notes stay private

    const member = (await ctx.t4.get("/api/teacher/defenses")).body.items;
    expect(member.length).toBeGreaterThanOrEqual(1);
    expect(member[0].roles).toContain("member");
  });

  it("freezes the dossier of a scheduled defense", async () => {
    expect((await studentUpload(ctx.s1, "final_thesis", makePdf("too late"))).status).toBe(409);
  });
});

describe("3.8 Defense report and archiving", () => {
  it("accepts the report from the jury president, never from another teacher or from the student", async () => {
    const url = `/api/defenses/${ctx.defense1.id}/report`;
    expect((await attach(ctx.t3.post(url), makePdf("pv"))).status).toBe(404); // a member
    expect((await attach(ctx.t1.post(url), makePdf("pv"))).status).toBe(404); // the supervisor
    expect((await attach(ctx.s1.post(url), makePdf("pv"))).status).toBe(403);

    const deposited = await attach(ctx.t2.post(url), makePdf("official report"));
    expect(deposited.status).toBe(201);
    ctx.reportId = deposited.body.report.id;
  });

  it("follows the state of the defense and records who deposited the report, and when", async () => {
    const defense = await Defense.findById(ctx.defense1.id);
    expect(defense.status).toBe("report_deposited");
    expect(defense.completedAt).toBeTruthy();
    expect(defense.reportDepositedAt).toBeTruthy();

    const report = await DocumentFile.findById(ctx.reportId);
    expect(report.type).toBe("defense_report");
    const president = await userOf("samira@univ.test");
    expect(String(report.versions[0].uploadedBy)).toBe(String(president._id));
  });

  it("lets the authorized people read the report, but not the student", async () => {
    for (const session of [ctx.admin, ctx.t1, ctx.t2]) {
      expect((await download(session, ctx.reportId)).status).toBe(200);
    }
    expect((await download(ctx.s1, ctx.reportId)).status).toBe(404);
  });

  it("archives the whole dossier in one digital file, which becomes read-only", async () => {
    expect((await ctx.admin.post(`/api/admin/defenses/${ctx.defense1.id}/archive`, {})).status).toBe(200);

    const archive = (await ctx.admin.get("/api/admin/archive")).body;
    expect(archive.total).toBe(1);
    const documents = archive.items[0].documents;
    expect(Object.keys(documents)).toHaveLength(4);
    expect(Object.values(documents).every(Boolean)).toBe(true); // authorization, thesis, plagiarism report, defense report

    expect((await attach(ctx.admin.post(`/api/defenses/${ctx.defense1.id}/report`), makePdf("again"))).status).toBe(409);
    expect((await ctx.s1.get("/api/student/defense")).body.defense.archived).toBe(true);
  });
});

describe("3.9 Administrator dashboard", () => {
  it("shows every indicator of the specification, coherent with what happened", async () => {
    const { body } = await ctx.admin.get("/api/admin/dashboard");
    expect(body.students).toMatchObject({ total: 3, assigned: 2, unassigned: 1 });
    expect(body.teachers.total).toBe(4);
    expect(body.subjects).toMatchObject({ proposed: 3, validated: 2, refused: 1, published: 2 });
    expect(body.applications).toMatchObject({ total: 3, accepted: 2, withdrawn: 1 });
    expect(body.projects).toEqual({ inProgress: 1, finished: 1 });
    expect(body.dossiers).toMatchObject({ total: 2, complete: 2, incomplete: 0 });
    expect(body.defenses).toMatchObject({ scheduled: 1, reportDeposited: 1, realised: 1, archived: 1 });
    expect(body.reports.deposited).toBe(1);
  });

  it("lists the administrative actions that are waiting", async () => {
    const keys = (await ctx.admin.get("/api/admin/dashboard")).body.pendingActions.map((action) => action.key);
    expect(keys).toContain("defenses_due");     // the second defense is today and not yet marked as done
    expect(keys).toContain("accounts_pending"); // Sara never activated her account
  });

  it("lets the administrator filter and search, and keeps the trace of every decision", async () => {
    expect((await ctx.admin.get("/api/admin/defenses?status=report_deposited")).body.total).toBe(1);
    expect((await ctx.admin.get("/api/admin/defenses?q=Yacine")).body.total).toBe(1);
    for (const action of ["records.import", "account.admin_created", "defense.schedule", "defense.report_deposit", "defense.archive"]) {
      expect((await ctx.admin.get(`/api/admin/audit/events?action=${action}`)).body.total, action).toBeGreaterThanOrEqual(1);
    }
  });
});