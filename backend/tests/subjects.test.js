// =====================================================
// backend/tests/subjects.test.js
// Teacher subjects: creation, quota (including simultaneous requests),
// ownership (IDOR), editing rules, workflow, audit.
// The admin steps of the workflow are tested through the service
// (their routes are built on Day 10).
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Subject, AuditLog } from "../src/models/index.js";
import { transitionSubject } from "../src/services/subject.service.js";
import {
  resetDatabase, createFixtures, createTeacherAccount, loginAs, withSession, ORIGIN,
} from "./helpers.js";

const BASE = "/api/teacher/subjects";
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
let teacher; // session of the teacher who has an account

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  teacher = withSession(await loginAs(fx.teacherUser.email));
});

// Creates a subject through the API and returns its view
async function createOne(session = teacher, overrides = {}) {
  const res = await session.post(BASE, { ...VALID, ...overrides });
  expect(res.status).toBe(201);
  return res.body.subject;
}

// A second teacher with his own account and session
async function secondTeacherSession() {
  const user = await createTeacherAccount(fx.teacherWithoutAccount);
  return withSession(await loginAs(user.email));
}

describe("Subject creation", () => {
  it("creates a draft owned by the teacher and exposes no internal field", async () => {
    const res = await teacher.post(BASE, VALID);
    expect(res.status).toBe(201);
    const { subject } = res.body;
    expect(subject.status).toBe("draft");
    expect(subject.history).toHaveLength(1);
    for (const hidden of ["slot", "teacher", "statusHistory", "__v", "_id"]) {
      expect(subject).not.toHaveProperty(hidden);
    }
    const stored = await Subject.findById(subject.id);
    expect(String(stored.teacher)).toBe(String(fx.teacher._id));
    expect(stored.slot).toBe(1);
  });

  it("refuses visitors, students and administrators", async () => {
    const visitor = await request(app).post(BASE).set("Origin", ORIGIN).send(VALID);
    expect(visitor.status).toBe(401);

    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await student.post(BASE, VALID)).status).toBe(403);

    const admin = withSession(await loginAs(fx.admin.email));
    expect((await admin.post(BASE, VALID)).status).toBe(403);
    expect(await Subject.countDocuments({})).toBe(0);
  });

  it("refuses fields the server alone decides (status, teacher, slot, review)", async () => {
    const extras = [
      { status: "validated" },
      { teacher: String(fx.teacherWithoutAccount._id) },
      { slot: 1 },
      { reviewComment: "approved" },
    ];
    for (const extra of extras) {
      const res = await teacher.post(BASE, { ...VALID, ...extra });
      expect(res.status).toBe(400);
    }
    expect(await Subject.countDocuments({})).toBe(0);
  });

  it("refuses invalid values and injection objects", async () => {
    const badInputs = [
      { title: "abc" },
      { description: "short" },
      { maxStudents: 99 },
      { maxStudents: 1.5 },
      { technologies: Array.from({ length: 21 }, (_, i) => `Tech${i}`) },
      { technologies: "Python" },
      { title: { $ne: null } },
    ];
    for (const bad of badInputs) {
      const res = await teacher.post(BASE, { ...VALID, ...bad });
      expect(res.status).toBe(400);
    }
  });

  it("removes duplicate technologies", async () => {
    const subject = await createOne(teacher, { technologies: ["Python", "Python", "React"] });
    expect(subject.technologies).toEqual(["Python", "React"]);
  });
});

describe("Maximum number of subjects per teacher", () => {
  it("refuses a 4th subject", async () => {
    for (let i = 0; i < 3; i++) await createOne();
    const res = await teacher.post(BASE, VALID);
    expect(res.status).toBe(409);
    expect(await Subject.countDocuments({})).toBe(3);
  });

  it("holds the limit even when 5 requests arrive at the same time", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => teacher.post(BASE, VALID))
    );
    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 201, 201, 409, 409]);
    expect(await Subject.countDocuments({})).toBe(3);
  });

  it("frees the slot when a draft is deleted", async () => {
    const subjects = [];
    for (let i = 0; i < 3; i++) subjects.push(await createOne());
    expect((await teacher.post(BASE, VALID)).status).toBe(409);
    expect((await teacher.delete(`${BASE}/${subjects[1].id}`)).status).toBe(200);
    expect((await teacher.post(BASE, VALID)).status).toBe(201);
  });

  it("is guaranteed by the database itself, not only by our code", async () => {
    await createOne(); // takes slot 1
    await expect(
      Subject.create({ ...VALID, teacher: fx.teacher._id, slot: 1 })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("reports the quota in the list", async () => {
    await createOne();
    await createOne();
    const res = await teacher.get(BASE);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.quota).toMatchObject({ used: 2, max: 3, remaining: 1 });
  });
});

describe("Ownership (IDOR protection)", () => {
  it("answers 404 to another teacher and leaves the subject untouched", async () => {
    const subject = await createOne();
    const other = await secondTeacherSession();
    const url = `${BASE}/${subject.id}`;

    expect((await other.get(url)).status).toBe(404);
    expect((await other.patch(url, { title: "Hacked title here" })).status).toBe(404);
    expect((await other.post(`${url}/submit`)).status).toBe(404);
    expect((await other.delete(url)).status).toBe(404);

    const stored = await Subject.findById(subject.id);
    expect(stored.title).toBe(VALID.title);
    expect(stored.status).toBe("draft");
  });

  it("lists only the subjects of the logged-in teacher", async () => {
    await createOne();
    await createOne();
    const other = await secondTeacherSession();
    await createOne(other);

    expect((await teacher.get(BASE)).body.items).toHaveLength(2);
    expect((await other.get(BASE)).body.items).toHaveLength(1);
  });

  it("refuses a malformed identifier", async () => {
    expect((await teacher.get(`${BASE}/not-an-id`)).status).toBe(400);
    expect((await teacher.delete(`${BASE}/123`)).status).toBe(400);
  });
});

describe("Editing, deleting and submitting", () => {
  it("edits a draft, but the status cannot be changed through an edit", async () => {
    const subject = await createOne();
    const url = `${BASE}/${subject.id}`;

    const edit = await teacher.patch(url, { title: "Nouveau titre du sujet" });
    expect(edit.status).toBe(200);
    expect(edit.body.subject.title).toBe("Nouveau titre du sujet");

    expect((await teacher.patch(url, { status: "validated" })).status).toBe(400);
    expect((await teacher.patch(url, {})).status).toBe(400);
    expect((await Subject.findById(subject.id)).status).toBe("draft");
  });

  it("submits a draft once, and refuses to submit it again", async () => {
    const subject = await createOne();
    const submit = await teacher.post(`${BASE}/${subject.id}/submit`);
    expect(submit.status).toBe(200);
    expect(submit.body.subject.status).toBe("submitted");
    expect(submit.body.subject.history.map((h) => h.status)).toEqual(["draft", "submitted"]);

    expect((await teacher.post(`${BASE}/${subject.id}/submit`)).status).toBe(409);
  });

  it("refuses to submit a subject without any technology", async () => {
    const subject = await createOne(teacher, { technologies: [] });
    const res = await teacher.post(`${BASE}/${subject.id}/submit`);
    expect(res.status).toBe(400);
    expect((await Subject.findById(subject.id)).status).toBe("draft");
  });

  it("locks a submitted subject: no edit, no delete", async () => {
    const subject = await createOne();
    await teacher.post(`${BASE}/${subject.id}/submit`);
    expect((await teacher.patch(`${BASE}/${subject.id}`, { title: "Autre titre du sujet" })).status).toBe(409);
    expect((await teacher.delete(`${BASE}/${subject.id}`)).status).toBe(409);
    expect(await Subject.countDocuments({})).toBe(1);
  });
});

describe("Workflow rules", () => {
  it("refuses a teacher performing administrator actions", async () => {
    const subject = await createOne();
    await teacher.post(`${BASE}/${subject.id}/submit`);
    await expect(transitionSubject(fx.teacherUser, subject.id, "validate", {}, null))
      .rejects.toMatchObject({ statusCode: 403 });
    await expect(transitionSubject(fx.teacherUser, subject.id, "start_review", {}, null))
      .rejects.toMatchObject({ statusCode: 403 });
  });

  it("does not let the administrator skip a step", async () => {
    const subject = await createOne();
    // draft -> validated: refused
    await expect(transitionSubject(fx.admin, subject.id, "validate", {}, null))
      .rejects.toMatchObject({ statusCode: 409 });
    await teacher.post(`${BASE}/${subject.id}/submit`);
    // submitted -> validated without opening the review: refused
    await expect(transitionSubject(fx.admin, subject.id, "validate", {}, null))
      .rejects.toMatchObject({ statusCode: 409 });
    expect((await Subject.findById(subject.id)).status).toBe("submitted");
  });

  it("runs the full cycle: review, changes requested, edit, resubmit", async () => {
    const { id } = await createOne();
    await teacher.post(`${BASE}/${id}/submit`);
    await transitionSubject(fx.admin, id, "start_review", {}, null);

    await expect(transitionSubject(fx.admin, id, "request_changes", {}, null))
      .rejects.toMatchObject({ statusCode: 400 }); // a comment is required
    await transitionSubject(fx.admin, id, "request_changes", { comment: "Précisez les objectifs." }, null);

    const seen = await teacher.get(`${BASE}/${id}`);
    expect(seen.body.subject.status).toBe("to_modify");
    expect(seen.body.subject.reviewComment).toBe("Précisez les objectifs.");

    const edit = await teacher.patch(`${BASE}/${id}`, { objectives: "Objectifs précisés et mesurables." });
    expect(edit.status).toBe(200);
    expect((await teacher.post(`${BASE}/${id}/submit`)).status).toBe(200);

    const final = await teacher.get(`${BASE}/${id}`);
    expect(final.body.subject.status).toBe("submitted");
    expect(final.body.subject.reviewComment).toBeNull();
    expect(final.body.subject.history.map((h) => h.status)).toEqual([
      "draft", "submitted", "under_review", "to_modify", "submitted",
    ]);
  });

  it("locks a validated subject", async () => {
    const { id } = await createOne();
    await teacher.post(`${BASE}/${id}/submit`);
    await transitionSubject(fx.admin, id, "start_review", {}, null);
    await transitionSubject(fx.admin, id, "validate", {}, null);

    expect((await teacher.patch(`${BASE}/${id}`, { title: "Autre titre du sujet" })).status).toBe(409);
    expect((await teacher.post(`${BASE}/${id}/submit`)).status).toBe(409);
    expect((await teacher.delete(`${BASE}/${id}`)).status).toBe(409);
  });

  it("frees the quota slot when a subject is refused", async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await createOne()).id);

    await teacher.post(`${BASE}/${ids[0]}/submit`);
    await transitionSubject(fx.admin, ids[0], "start_review", {}, null);
    await transitionSubject(fx.admin, ids[0], "refuse", { comment: "Hors périmètre." }, null);

    expect((await teacher.post(BASE, VALID)).status).toBe(201); // the freed slot
    expect((await teacher.post(BASE, VALID)).status).toBe(409); // full again

    const list = await teacher.get(BASE);
    const refused = list.body.items.find((item) => item.id === ids[0]);
    expect(refused.status).toBe("refused");
    expect(refused.reviewComment).toBe("Hors périmètre.");
    expect(list.body.quota.used).toBe(3);
  });
});

describe("Audit trail", () => {
  it("records creations, submissions and refused transitions", async () => {
    const { id } = await createOne();
    await teacher.post(`${BASE}/${id}/submit`);
    await expect(transitionSubject(fx.admin, id, "validate", {}, null))
      .rejects.toMatchObject({ statusCode: 409 });

    const logs = await AuditLog.find({}).lean();
    const has = (action, outcome) => logs.some((log) => log.action === action && log.outcome === outcome);
    expect(has("subject.create", "success")).toBe(true);
    expect(has("subject.submit", "success")).toBe(true);
    expect(has("subject.validate", "failure")).toBe(true);
  });
});