// =====================================================
// backend/tests/auditEvents.test.js
// The audit log page: access, order, author, filters, search, dates,
// pagination, validation, and the cleaning of the details.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { sanitizeDetails } from "../src/services/audit.service.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

const URL = "/api/admin/audit/events";
let fx;
let admin;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));
});

const iso = (days) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

// Three audited actions of the administrator
async function makeEvents() {
  const first = (await admin.post("/api/admin/rooms", { name: "Salle A" })).body.room;
  await admin.post("/api/admin/rooms", { name: "Salle B" });
  await admin.patch(`/api/admin/rooms/${first.id}`, { isActive: false });
}

describe("Access control", () => {
  it("refuses visitors, teachers and students", async () => {
    expect((await request(app).get(URL).set("Origin", ORIGIN)).status).toBe(401);
    for (const email of [fx.teacherUser.email, fx.studentUser.email]) {
      expect((await withSession(await loginAs(email)).get(URL)).status).toBe(403);
    }
  });
});

describe("Listing", () => {
  it("shows the newest events first, with their author", async () => {
    await makeEvents();
    const res = await admin.get(URL);
    expect(res.status).toBe(200);
    expect(res.body.items.slice(0, 3).map((event) => event.action)).toEqual(["room.update", "room.create", "room.create"]);

    const event = res.body.items[0];
    expect(Object.keys(event).sort()).toEqual([
      "action", "actor", "createdAt", "details", "id", "ip", "outcome", "resourceId", "resourceType",
    ]);
    expect(event.actor).toMatchObject({ email: fx.admin.email, role: "admin" });
    expect(event.resourceType).toBe("room");
    expect(new Date(event.createdAt).getTime()).not.toBeNaN();
  });

  it("filters by action and lists the actions that exist", async () => {
    await makeEvents();
    expect((await admin.get(`${URL}?action=room.create`)).body.total).toBe(2);
    expect((await admin.get(`${URL}?action=room.update`)).body.total).toBe(1);
    expect((await admin.get(`${URL}?action=nothing.here`)).body.total).toBe(0);

    const { actions } = (await admin.get(URL)).body;
    expect(actions).toContain("room.create");
    expect([...actions].sort()).toEqual(actions);
  });

  it("filters by result: a failed login is recorded as a failure", async () => {
    const wrong = await request(app).post("/api/auth/login").set("Origin", ORIGIN)
      .send({ email: fx.admin.email, password: "Wrong-Password-123!" });
    expect(wrong.status).toBeGreaterThanOrEqual(400);

    const failures = (await admin.get(`${URL}?outcome=failure`)).body;
    expect(failures.total).toBeGreaterThanOrEqual(1);
    expect(failures.items.every((event) => event.outcome === "failure")).toBe(true);
    const successes = (await admin.get(`${URL}?outcome=success`)).body;
    expect(successes.items.every((event) => event.outcome === "success")).toBe(true);
  });

  it("searches by author, and never treats the text as a pattern", async () => {
    await makeEvents();
    const byAdmin = (await admin.get(`${URL}?q=${encodeURIComponent(fx.admin.email.split("@")[0])}`)).body;
    expect(byAdmin.total).toBeGreaterThan(0);
    expect(byAdmin.items.every((event) => event.actor?.email === fx.admin.email)).toBe(true);

    expect((await admin.get(`${URL}?q=introuvable`)).body.total).toBe(0);
    for (const text of ["(.*", ".*", "[a-z]+", "$ne"]) {
      const res = await admin.get(`${URL}?q=${encodeURIComponent(text)}`);
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(0);
    }
  });

  it("filters by date, the last day included", async () => {
    await makeEvents();
    expect((await admin.get(`${URL}?action=room.create&from=${iso(0)}&to=${iso(0)}`)).body.total).toBe(2);
    expect((await admin.get(`${URL}?action=room.create&to=${iso(-1)}`)).body.total).toBe(0);
    expect((await admin.get(`${URL}?action=room.create&from=${iso(1)}`)).body.total).toBe(0);
  });

  it("paginates", async () => {
    await makeEvents();
    const all = (await admin.get(URL)).body;
    const page = (await admin.get(`${URL}?limit=2&page=2`)).body;
    expect(page.pages).toBe(Math.ceil(all.total / 2));
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items[0].id).toBe(all.items[2].id);
  });

  it("refuses invalid filters", async () => {
    for (const params of [
      "outcome=maybe", "action=Room.Create", "action=a b", "action[$ne]=x", "from=2027-02-30",
      "from=2027-06-02&to=2027-06-01", "limit=101", "page=0", "foo=1", "q=" + "x".repeat(101),
    ]) {
      expect((await admin.get(`${URL}?${params}`)).status, params).toBe(400);
    }
  });
});

describe("Details of an event", () => {
  it("hides secrets, nested data and long values", () => {
    const cleaned = sanitizeDetails({
      reason: "locked", version: 2, replaced: false,
      token: "abc", activationTokenHash: "abc", password: "x", Authorization: "Bearer x", cookie: "sid=1",
      nested: { deep: "data" }, nothing: null, long: "x".repeat(500),
    });
    expect(Object.keys(cleaned).sort()).toEqual(["long", "nested", "reason", "replaced", "version"]);
    expect(cleaned.nested).toBe("[objet]");
    expect(cleaned.long).toHaveLength(200);
  });

  it("copes with missing details", () => {
    expect(sanitizeDetails(undefined)).toEqual({});
    expect(sanitizeDetails("text")).toEqual({});
  });
});