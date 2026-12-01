// =====================================================
// backend/tests/catalogue.test.js
// Student catalogue: access control, visibility (nothing but validated
// subjects), exact fields returned, search, filters, pagination,
// remaining places.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Subject, Application, Assignment } from "../src/models/index.js";
import { SUBJECT_DOMAINS, RULES } from "../src/config/constants.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

const BASE = "/api/student/catalogue";
const [AI, WEB, NETWORK] = SUBJECT_DOMAINS;
const q = (params) => `${BASE}?${new URLSearchParams(params)}`; // builds a safe address

let fx;
let student;
const ids = {}; // ids of the subjects created by the test data

function subjectData(overrides) {
  return {
    description: "Description détaillée du sujet de projet de fin d'études.",
    problem: "Problématique du sujet.",
    objectives: "Objectifs du sujet.",
    technologies: ["Python"],
    maxStudents: 1,
    domain: AI,
    academicYear: RULES.CURRENT_ACADEMIC_YEAR,
    ...overrides,
  };
}

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });

beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  student = withSession(await loginAs(fx.studentUser.email));

  const teacher1 = fx.teacher._id;
  const teacher2 = fx.teacherWithoutAccount._id;
  const make = async (key, data) => { ids[key] = String((await Subject.create(subjectData(data)))._id); };

  // ----- 3 VISIBLE subjects (validated, current year) -----
  await make("fraud", {
    teacher: teacher1, status: "validated", title: "Détection de fraude bancaire",
    technologies: ["Python", "PyTorch"], domain: AI, maxStudents: 2,
    reviewedAt: new Date("2026-10-01"),
  });
  await make("elearning", {
    teacher: teacher1, status: "validated", title: "Plateforme e-learning",
    technologies: ["React", "Node.js"], domain: WEB, reviewedAt: new Date("2026-10-03"),
  });
  await make("network", {
    teacher: teacher2, status: "validated", title: "Supervision réseau",
    technologies: ["Docker", "python"], domain: NETWORK, reviewedAt: new Date("2026-10-02"),
  });

  // ----- HIDDEN subjects: titles all contain SECRET -----
  for (const status of ["draft", "submitted", "under_review", "to_modify", "refused", "closed"]) {
    await make(`hidden_${status}`, {
      teacher: teacher1, status, title: `SECRET sujet ${status}`, technologies: ["SecretTech"],
      reviewComment: "Commentaire interne confidentiel",
    });
  }
  await make("old_year", {
    teacher: teacher1, status: "validated", title: "SECRET sujet ancienne année",
    academicYear: "2025-2026",
  });
});

describe("Access control", () => {
  it("refuses visitors, teachers and administrators on all three routes", async () => {
    const urls = [BASE, `${BASE}/filters`, `${BASE}/${ids.fraud}`];

    for (const url of urls) {
      const visitor = await request(app).get(url).set("Origin", ORIGIN);
      expect(visitor.status).toBe(401);
    }
    const teacher = withSession(await loginAs(fx.teacherUser.email));
    const admin = withSession(await loginAs(fx.admin.email));
    for (const session of [teacher, admin]) {
      for (const url of urls) expect((await session.get(url)).status).toBe(403);
    }
  });
});

describe("Visibility", () => {
  it("lists the validated subjects of the current year, and nothing else", async () => {
    const res = await student.get(BASE);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.items.map((item) => item.title).sort()).toEqual([
      "Détection de fraude bancaire", "Plateforme e-learning", "Supervision réseau",
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET|confidentiel|SecretTech/);
  });

  it("finds no hidden subject, even by typing its exact title", async () => {
    const res = await student.get(q({ q: "SECRET" }));
    expect(res.body.total).toBe(0);
    expect((await student.get(q({ technology: "SecretTech" }))).body.total).toBe(0);
  });

  it("answers 404 for every hidden subject, 200 for a visible one", async () => {
    const hidden = Object.keys(ids).filter((key) => key.startsWith("hidden_") || key === "old_year");
    expect(hidden).toHaveLength(7);
    for (const key of hidden) {
      expect((await student.get(`${BASE}/${ids[key]}`)).status).toBe(404);
    }
    const visible = await student.get(`${BASE}/${ids.fraud}`);
    expect(visible.status).toBe(200);
    expect(visible.body.subject.title).toBe("Détection de fraude bancaire");
  });

  it("refuses malformed identifiers", async () => {
    expect((await student.get(`${BASE}/not-an-id`)).status).toBe(400);
    expect((await student.get(`${BASE}/aaaaaaaaaaaaaaaaaaaaaaaa`)).status).toBe(404);
  });

  it("hides a subject as soon as it is no longer validated", async () => {
    await Subject.updateOne({ _id: ids.fraud }, { $set: { status: "closed" } });
    expect((await student.get(`${BASE}/${ids.fraud}`)).status).toBe(404);
    expect((await student.get(BASE)).body.total).toBe(2);
  });
});

describe("Fields returned to a student (exact whitelist)", () => {
  it("returns exactly the expected fields in the list", async () => {
    const res = await student.get(BASE);
    const item = res.body.items[0];
    expect(Object.keys(item).sort()).toEqual([
      "domain", "id", "maxStudents", "placesLeft", "publishedAt",
      "summary", "teacher", "technologies", "title",
    ]);
    expect(Object.keys(item.teacher).sort()).toEqual(["department", "id", "name"]);
  });

  it("returns exactly the expected fields in the detail", async () => {
    const res = await student.get(`${BASE}/${ids.fraud}`);
    expect(Object.keys(res.body.subject).sort()).toEqual([
      "academicYear", "constraints", "description", "domain", "id", "maxStudents",
      "objectives", "placesLeft", "prerequisites", "problem", "publishedAt",
      "teacher", "technologies", "title",
    ]);
    // No email, no status, no review data, no history
    expect(JSON.stringify(res.body.subject)).not.toMatch(/email|status|reviewComment|statusHistory|slot/i);
  });
});

describe("Search", () => {
  it("ignores accents and capitals", async () => {
    expect((await student.get(q({ q: "detection" }))).body.items.map((i) => i.title)).toEqual([
      "Détection de fraude bancaire",
    ]);
    expect((await student.get(q({ q: "FRAUDE" }))).body.total).toBe(1);
    expect((await student.get(q({ q: "reseau" }))).body.total).toBe(1);
  });

  it("searches in technologies, domain and teacher name", async () => {
    expect((await student.get(q({ q: "pytorch" }))).body.total).toBe(1);
    expect((await student.get(q({ q: "Teacher2" }))).body.items.map((i) => i.title)).toEqual(["Supervision réseau"]);
    expect((await student.get(q({ q: "mobile" }))).body.total).toBe(1); // the "web et mobile" domain
  });

  it("requires every word typed to match", async () => {
    // "python" is in two subjects, "reseau" in one: only that one has both
    expect((await student.get(q({ q: "python reseau" }))).body.items.map((i) => i.title)).toEqual(["Supervision réseau"]);
    expect((await student.get(q({ q: "python inexistant" }))).body.total).toBe(0);
  });

  it("treats special characters as plain text, never as a pattern", async () => {
    for (const text of ["(.*", ".*", "[a-z]+", "\\", "$ne", "{}"]) {
      const res = await student.get(q({ q: text }));
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(0);
    }
  });

  it("refuses a search text that is too long", async () => {
    expect((await student.get(q({ q: "x".repeat(101) }))).status).toBe(400);
  });
});

describe("Filters", () => {
  it("filters by domain, technology and teacher", async () => {
    expect((await student.get(q({ domain: NETWORK }))).body.items.map((i) => i.title)).toEqual(["Supervision réseau"]);
    // "Python" and "python" are the same technology
    expect((await student.get(q({ technology: "PYTHON" }))).body.total).toBe(2);
    expect((await student.get(q({ teacher: String(fx.teacher._id) }))).body.total).toBe(2);
  });

  it("combines several filters", async () => {
    expect((await student.get(q({ technology: "python", domain: AI }))).body.total).toBe(1);
    expect((await student.get(q({ technology: "python", teacher: String(fx.teacher._id), q: "fraude" }))).body.total).toBe(1);
    expect((await student.get(q({ domain: WEB, technology: "python" }))).body.total).toBe(0);
  });

  it("refuses invalid or unknown parameters", async () => {
    const bad = [
      { domain: "Domaine inventé" },
      { teacher: "not-an-id" },
      { technology: "" },
      { sort: "random" },
      { foo: "1" },
      { limit: "101" },
      { page: "0" },
    ];
    for (const params of bad) expect((await student.get(q(params))).status).toBe(400);
  });

  it("refuses injection attempts in the address", async () => {
    expect((await student.get(`${BASE}?teacher[$ne]=x`)).status).toBe(400);
    expect((await student.get(`${BASE}?domain[$ne]=x`)).status).toBe(400);
    expect((await student.get(`${BASE}?q[$regex]=.*`)).status).toBe(400);
  });

  it("lists only values that exist in the visible catalogue", async () => {
    const res = await student.get(`${BASE}/filters`);
    expect(res.status).toBe(200);

    const python = res.body.technologies.find((tech) => tech.value.toLowerCase() === "python");
    expect(python.count).toBe(2);
    expect(res.body.domains.map((d) => d.value).sort()).toEqual([AI, NETWORK, WEB].sort());
    expect(res.body.teachers).toHaveLength(2);
    expect(JSON.stringify(res.body)).not.toMatch(/SecretTech/);
  });
});

describe("Sorting, pagination and places", () => {
  it("sorts alphabetically by default, or by publication date", async () => {
    const byTitle = await student.get(BASE);
    expect(byTitle.body.items.map((i) => i.title)).toEqual([
      "Détection de fraude bancaire", "Plateforme e-learning", "Supervision réseau",
    ]);
    const recent = await student.get(q({ sort: "recent" }));
    expect(recent.body.items.map((i) => i.title)).toEqual([
      "Plateforme e-learning", "Supervision réseau", "Détection de fraude bancaire",
    ]);
  });

  it("paginates", async () => {
    const first = await student.get(q({ limit: "2", page: "1" }));
    expect(first.body.items).toHaveLength(2);
    expect(first.body).toMatchObject({ total: 3, pages: 2, page: 1 });
    const second = await student.get(q({ limit: "2", page: "2" }));
    expect(second.body.items).toHaveLength(1);
  });

  it("shows how many places are left", async () => {
    const before = await student.get(`${BASE}/${ids.fraud}`); // capacity 2
    expect(before.body.subject.placesLeft).toBe(2);

    const application = await Application.create({
      student: fx.student._id, subject: ids.fraud, status: "accepted",
    });
    await Assignment.create({
      student: fx.student._id, subject: ids.fraud, teacher: fx.teacher._id,
      application: application._id, assignedBy: fx.admin._id,
    });

    const after = await student.get(`${BASE}/${ids.fraud}`);
    expect(after.body.subject.placesLeft).toBe(1);
    const list = await student.get(q({ q: "fraude" }));
    expect(list.body.items[0].placesLeft).toBe(1);
  });
});