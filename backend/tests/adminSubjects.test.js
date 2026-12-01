// =====================================================
// backend/tests/adminSubjects.test.js
// Administrator review of subjects: access control, privacy of drafts,
// listing, the full decision cycle, workflow protection, race conditions, audit.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Subject, AuditLog } from "../src/models/index.js";
import {
  resetDatabase, createFixtures, createTeacherAccount, loginAs, withSession, ORIGIN,
} from "./helpers.js";

const ADMIN = "/api/admin/subjects";
const TEACHER = "/api/teacher/subjects";
const VALID = {
  title: "Détection de fraude bancaire",
  domain: "Intelligence artificielle et apprentissage automatique",
  description: "Description détaillée du sujet de projet de fin d'études.",
  problem: "Comment détecter automatiquement les transactions frauduleuses ?",
  objectives: "Concevoir, entraîner et évaluer un modèle de détection.",
  technologies: ["Python", "scikit-learn"],
  maxStudents: 1,
};

let fx;
let admin;
let teacher;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));
  teacher = withSession(await loginAs(fx.teacherUser.email));
});

// A subject created and submitted by a teacher; returns its id
async function submittedSubject(session = teacher, overrides = {}) {
  const created = await session.post(TEACHER, { ...VALID, ...overrides });
  expect(created.status).toBe(201);
  const id = created.body.subject.id;
  expect((await session.post(`${TEACHER}/${id}/submit`)).status).toBe(200);
  return id;
}

// An administrator decision
const act = (id, path, body = {}) => admin.post(`${ADMIN}/${id}/${path}`, body);

describe("Access control", () => {
  it("refuses visitors", async () => {
    const res = await request(app).get(ADMIN).set("Origin", ORIGIN);
    expect(res.status).toBe(401);
  });

  it("refuses teachers and students on every admin subject route", async () => {
    const id = await submittedSubject();
    const student = withSession(await loginAs(fx.studentUser.email));

    for (const session of [teacher, student]) {
      expect((await session.get(ADMIN)).status).toBe(403);
      expect((await session.get(`${ADMIN}/${id}`)).status).toBe(403);
      expect((await session.post(`${ADMIN}/${id}/validate`, {})).status).toBe(403);
    }
    // A teacher cannot validate his own subject
    expect((await Subject.findById(id)).status).toBe("submitted");
    const denied = await AuditLog.find({ action: "access.denied" }).lean();
    expect(denied.length).toBeGreaterThanOrEqual(6);
  });
});

describe("Listing", () => {
  it("hides drafts: not in the list, not in the counts, 404 on their page", async () => {
    const draft = (await teacher.post(TEACHER, VALID)).body.subject;
    await submittedSubject();

    const list = await admin.get(ADMIN);
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect(list.body.counts).toMatchObject({ submitted: 1, all: 1 });
    expect(list.body.items.map((item) => item.id)).not.toContain(draft.id);

    expect((await admin.get(`${ADMIN}/${draft.id}`)).status).toBe(404);
    expect((await admin.get(`${ADMIN}?status=draft`)).status).toBe(400);
  });

  it("lists the subjects of every teacher, with the teacher's name", async () => {
    await submittedSubject();
    const other = withSession(await loginAs((await createTeacherAccount(fx.teacherWithoutAccount)).email));
    await submittedSubject(other);

    const list = await admin.get(ADMIN);
    expect(list.body.total).toBe(2);
    expect(list.body.items.map((item) => item.teacherName).sort()).toEqual([
      "Teacher1 Test", "Teacher2 Test",
    ]);
  });

  it("filters by one or several statuses", async () => {
    const first = await submittedSubject();
    await submittedSubject();
    await act(first, "start-review");

    expect((await admin.get(`${ADMIN}?status=submitted`)).body.total).toBe(1);
    expect((await admin.get(`${ADMIN}?status=under_review`)).body.total).toBe(1);
    expect((await admin.get(`${ADMIN}?status=submitted,under_review`)).body.total).toBe(2);
    expect((await admin.get(`${ADMIN}?status=validated`)).body.total).toBe(0);
  });

  it("refuses invalid filters", async () => {
    for (const query of ["status=nope", "status=", "limit=1000", "page=0", "foo=1"]) {
      expect((await admin.get(`${ADMIN}?${query}`)).status).toBe(400);
    }
  });

  it("shows the full subject with its teacher and history, and no secret", async () => {
    const id = await submittedSubject();
    const res = await admin.get(`${ADMIN}/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.subject.teacher).toMatchObject({
      name: "Teacher1 Test", email: "teacher1@test.local",
    });
    expect(res.body.subject.history[0].by).toEqual({ email: fx.teacherUser.email, role: "teacher" });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);

    expect((await admin.get(`${ADMIN}/not-an-id`)).status).toBe(400);
    expect((await admin.get(`${ADMIN}/aaaaaaaaaaaaaaaaaaaaaaaa`)).status).toBe(404);
  });
});

describe("Decisions", () => {
  it("runs the full cycle: review, changes requested, resubmit, validate", async () => {
    const id = await submittedSubject();

    const review = await act(id, "start-review");
    expect(review.status).toBe(200);
    expect(review.body.subject.status).toBe("under_review");

    // A reason is mandatory when asking for changes
    expect((await act(id, "request-changes")).status).toBe(400);
    const changes = await act(id, "request-changes", { comment: "Précisez les objectifs du projet." });
    expect(changes.status).toBe(200);
    expect(changes.body.subject.status).toBe("to_modify");

    // The teacher sees the comment, fixes the subject and resubmits
    const seen = await teacher.get(`${TEACHER}/${id}`);
    expect(seen.body.subject.reviewComment).toBe("Précisez les objectifs du projet.");
    expect((await teacher.patch(`${TEACHER}/${id}`, { objectives: "Objectifs précisés et mesurables." })).status).toBe(200);
    expect((await teacher.post(`${TEACHER}/${id}/submit`)).status).toBe(200);

    await act(id, "start-review");
    const validated = await act(id, "validate");
    expect(validated.status).toBe(200);
    expect(validated.body.subject.status).toBe("validated");
    expect(validated.body.subject.reviewedAt).toBeTruthy();
    expect(validated.body.subject.history.map((h) => h.status)).toEqual([
      "draft", "submitted", "under_review", "to_modify", "submitted", "under_review", "validated",
    ]);

    // Once validated, the teacher can no longer touch it
    expect((await teacher.patch(`${TEACHER}/${id}`, { title: "Autre titre du sujet" })).status).toBe(409);
  });

  it("requires a reason to refuse, and frees the teacher's quota slot", async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await teacher.post(TEACHER, VALID)).body.subject.id);
    await teacher.post(`${TEACHER}/${ids[0]}/submit`);
    await act(ids[0], "start-review");

    expect((await act(ids[0], "refuse")).status).toBe(400);
    expect((await act(ids[0], "refuse", { comment: "   " })).status).toBe(400);
    const refused = await act(ids[0], "refuse", { comment: "Hors du périmètre du master." });
    expect(refused.status).toBe(200);
    expect(refused.body.subject.status).toBe("refused");

    // The teacher sees the reason and can create a new subject
    const seen = await teacher.get(`${TEACHER}/${ids[0]}`);
    expect(seen.body.subject.reviewComment).toBe("Hors du périmètre du master.");
    expect((await teacher.post(TEACHER, VALID)).status).toBe(201);
  });

  it("does not let the administrator skip a step", async () => {
    const id = await submittedSubject();
    expect((await act(id, "validate")).status).toBe(409); // submitted -> validated
    expect((await act(id, "refuse", { comment: "Pas sérieux du tout." })).status).toBe(409);
    expect((await act(id, "close")).status).toBe(409);
    expect((await Subject.findById(id)).status).toBe("submitted");

    await act(id, "start-review");
    expect((await act(id, "start-review")).status).toBe(409); // twice
  });

  it("has a single winner when two administrators act at the same time", async () => {
    const id = await submittedSubject();
    const results = await Promise.all([act(id, "start-review"), act(id, "start-review")]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it("closes a validated subject only", async () => {
    const id = await submittedSubject();
    await act(id, "start-review");
    await act(id, "validate");
    const closed = await act(id, "close");
    expect(closed.status).toBe(200);
    expect(closed.body.subject.status).toBe("closed");
    expect((await act(id, "close")).status).toBe(409);
  });

  it("refuses unknown actions, extra fields and oversized comments", async () => {
    const id = await submittedSubject();
    await act(id, "start-review");
    expect((await act(id, "explode")).status).toBe(400);
    expect((await act(id, "validate", { comment: "ok", status: "validated" })).status).toBe(400);
    expect((await act(id, "refuse", { comment: "x".repeat(1001) })).status).toBe(400);
    expect((await act("not-an-id", "validate")).status).toBe(400);
    expect((await act("aaaaaaaaaaaaaaaaaaaaaaaa", "validate")).status).toBe(404);
  });
});

describe("Audit trail", () => {
  it("records every decision with the administrator as actor", async () => {
    const id = await submittedSubject();
    await act(id, "start-review");
    await act(id, "validate");
    await act(id, "validate"); // refused (409)

    const logs = await AuditLog.find({ resourceId: id }).lean();
    const has = (action, outcome) => logs.some((log) => log.action === action && log.outcome === outcome);
    expect(has("subject.start_review", "success")).toBe(true);
    expect(has("subject.validate", "success")).toBe(true);
    expect(has("subject.validate", "failure")).toBe(true);

    const validation = logs.find((log) => log.action === "subject.validate" && log.outcome === "success");
    expect(String(validation.actor)).toBe(String(fx.admin._id));
    expect(validation.actorRole).toBe("admin");
  });
});