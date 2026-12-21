// =====================================================
// backend/tests/routeSecurity.test.js
// Inventory of EVERY route of the application, then:
//   1. visitors (not logged in) get 401 on every route except the login flow
//   2. a role that does not belong to an area gets 403 on all its routes
//        /api/admin/*     administrators only
//        /api/teacher/*   teachers only
//        /api/student/*   students only
//        shared areas     listed in AREAS below
// A new route outside these areas makes the test fail: decide its rule, then
// add it to AREAS (or to PUBLIC_PREFIXES if it must be public).
// =====================================================

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import request from "supertest";

// ---- Step 1: record where each router is mounted. This MUST happen before
// the application is loaded, which is why the imports below are dynamic.
const mounts = new Map();
const originalUse = express.application.use;
express.application.use = function recordingUse(...args) {
  const hasPath = typeof args[0] === "string";
  const prefix = hasPath ? args[0] : "";
  for (const handler of args.slice(hasPath ? 1 : 0).flat(Infinity)) {
    if (handler && Array.isArray(handler.stack)) mounts.set(handler, prefix);
  }
  return originalUse.apply(this, args);
};

const { default: app } = await import("../src/app.js");
express.application.use = originalUse;
const { connectDatabase, disconnectDatabase } = await import("../src/config/db.js");
const { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } = await import("./helpers.js");

// ---------- CONFIGURATION ----------
// Routes that visitors may reach (login, activation, password reset, health check)
const PUBLIC_PREFIXES = ["/api/auth/", "/api/health"];

// Who may use each area. Everything not listed here is refused by the test.
const AREAS = [
  { prefix: "/api/admin/", allowed: ["admin"] },
  { prefix: "/api/teacher/", allowed: ["teacher"] },
  { prefix: "/api/student/", allowed: ["student"] },
  { prefix: "/api/notifications", allowed: ["admin", "teacher", "student"] },
  { prefix: "/api/documents/", allowed: ["admin", "teacher", "student"] }, // ownership is checked per document (404)
  { prefix: "/api/defenses/", allowed: ["admin", "teacher"] },             // report deposit: never students
];
const SAMPLE_VALUES = { id: "aaaaaaaaaaaaaaaaaaaaaaaa", type: "final_thesis" };
const ROLES = ["admin", "teacher", "student"];
// -----------------------------------

// ---- Step 2: walk the routes of the application
const routes = [];
const unrecordedMounts = [];

function collect(stack, prefix) {
  for (const layer of stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        if (method.startsWith("_")) continue;
        const fullPath = (prefix + layer.route.path).replace(/(.)\/$/, "$1");
        routes.push({ method: method.toUpperCase(), path: fullPath });
      }
    } else if (Array.isArray(layer.handle?.stack)) {
      if (!mounts.has(layer.handle)) unrecordedMounts.push(layer.name);
      collect(layer.handle.stack, prefix + (mounts.get(layer.handle) ?? ""));
    }
  }
}
collect(app.router?.stack ?? app._router?.stack ?? [], "");

const unique = new Map(routes.map((route) => [`${route.method} ${route.path}`, route]));
const allRoutes = [...unique.values()];

const label = (route) => `${route.method} ${route.path}`;
const toUrl = (path) => path.replace(/:([A-Za-z]+)/g, (_, name) => SAMPLE_VALUES[name] ?? "x");
const isPublic = (path) => PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix));
const areaOf = (path) => AREAS.find((area) => path.startsWith(area.prefix));
const protectedRoutes = allRoutes.filter((route) => !isPublic(route.path));

let sessions;

beforeAll(async () => {
  await connectDatabase();
  await resetDatabase();
  const fx = await createFixtures();
  sessions = {
    admin: withSession(await loginAs(fx.admin.email)),
    teacher: withSession(await loginAs(fx.teacherUser.email)),
    student: withSession(await loginAs(fx.studentUser.email)),
  };
});
afterAll(async () => { await disconnectDatabase(); });

describe("Route inventory", () => {
  it("finds the routes of the application", () => {
    // If this fails, the test could not read the routes: tell me, do not delete the test
    expect(allRoutes.length, `only ${allRoutes.length} routes found`).toBeGreaterThan(50);
    expect(unrecordedMounts, "routers mounted in a way this test cannot see").toEqual([]);
  });

  it("puts every route in a known area", () => {
    const unknown = protectedRoutes.filter((route) => !areaOf(route.path)).map(label);
    expect(unknown, "routes outside every area: decide who may use them").toEqual([]);
  });
});

describe("Visitors", () => {
  it("get 401 on every route except the public ones", async () => {
    const leaks = [];
    for (const route of protectedRoutes) {
      const res = await request(app)[route.method.toLowerCase()](toUrl(route.path)).set("Origin", ORIGIN);
      if (res.status !== 401) leaks.push(`${label(route)} -> ${res.status}`);
    }
    expect(leaks, "routes that do not require a login").toEqual([]);
  }, 120000);
});

describe("Roles", () => {
  it("get 403 on every area that is not theirs", async () => {
    const leaks = [];
    for (const route of protectedRoutes) {
      const area = areaOf(route.path);
      if (!area) continue;
      for (const role of ROLES.filter((item) => !area.allowed.includes(item))) {
        const session = sessions[role];
        const send = session[route.method.toLowerCase()];
        if (!send) throw new Error(`The test client has no "${route.method}" method`);
        const res = await send.call(session, toUrl(route.path), {});
        if (res.status !== 403) leaks.push(`${role} ${label(route)} -> ${res.status}`);
      }
    }
    expect(leaks, "wrong roles that were not refused with 403").toEqual([]);
  }, 180000);
});