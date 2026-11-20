// =====================================================
// backend/tests/rbac.test.js
// Roles, permissions, ownership, account status.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { User, AuditLog } from "../src/models/index.js";
import { requirePermission } from "../src/middleware/rbac.js";
import { assertTeacherOwns, assertStudentOwns } from "../src/utils/ownership.js";
import { resetDatabase, createFixtures, loginAs, TEST_PASSWORD, ORIGIN } from "./helpers.js";

let fx;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
});

describe("Role-based access control", () => {
  it("refuses unauthenticated requests on admin routes", async () => {
    const res = await request(app).get("/api/admin/users").set("Origin", ORIGIN);
    expect(res.status).toBe(401);
  });

  it("refuses students and teachers on admin routes", async () => {
    for (const email of [fx.studentUser.email, fx.teacherUser.email]) {
      const { agent } = await loginAs(email);
      const res = await agent.get("/api/admin/users").set("Origin", ORIGIN);
      expect(res.status).toBe(403);
    }
  });

  it("allows admins and never leaks password hashes or tokens", async () => {
    const { agent } = await loginAs(fx.admin.email);
    const res = await agent.get("/api/admin/users").set("Origin", ORIGIN);
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBe(3);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("argon2");
    expect(text).not.toContain("TokenHash");
  });

  it("refuses a student calling an admin action even with a valid CSRF token", async () => {
    const { agent, csrf } = await loginAs(fx.studentUser.email);
    const res = await agent.post("/api/admin/accounts/provision").set("Origin", ORIGIN).set("X-CSRF-Token", csrf);
    expect(res.status).toBe(403);
  });

  it("audits every denied access", async () => {
    const { agent } = await loginAs(fx.studentUser.email);
    await agent.get("/api/admin/users").set("Origin", ORIGIN);
    const denied = await AuditLog.find({ action: "access.denied" }).lean();
    expect(denied.length).toBe(1);
    expect(denied[0].actorRole).toBe("student");
  });

  it("crashes at startup on an unknown permission name (typo protection)", () => {
    expect(() => requirePermission("typo:permission")).toThrow();
  });
});

describe("Ownership (IDOR protection)", () => {
  it("answers 404 when a teacher touches another teacher's resource", () => {
    const teacherA = { role: "teacher", teacher: { _id: "aaa" } };
    expect(() => assertTeacherOwns(teacherA, "aaa")).not.toThrow();
    try {
      assertTeacherOwns(teacherA, "bbb");
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(error.statusCode).toBe(404);
    }
  });

  it("never lets an admin or a student pass a teacher ownership check", () => {
    expect(() => assertTeacherOwns({ role: "admin" }, "aaa")).toThrow();
    expect(() => assertTeacherOwns({ role: "student", student: "aaa" }, "aaa")).toThrow();
  });

  it("answers 404 when a student touches another student's resource", () => {
    const student = { role: "student", student: "s1" };
    expect(() => assertStudentOwns(student, "s1")).not.toThrow();
    expect(() => assertStudentOwns(student, "s2")).toThrow();
  });
});

describe("Account provisioning and status", () => {
  it("provisions pending accounts whose role and email come from the records", async () => {
    const { agent, csrf } = await loginAs(fx.admin.email);
    const res = await agent.post("/api/admin/accounts/provision").set("Origin", ORIGIN).set("X-CSRF-Token", csrf);
    expect(res.status).toBe(200);
    expect(res.body.created.students).toBe(1);
    expect(res.body.created.teachers).toBe(1);

    const studentAccount = await User.findOne({ student: fx.studentWithoutAccount._id });
    expect(studentAccount.role).toBe("student");
    expect(studentAccount.status).toBe("pending");
    expect(studentAccount.email).toBe(fx.studentWithoutAccount.email);

    const again = await agent.post("/api/admin/accounts/provision").set("Origin", ORIGIN).set("X-CSRF-Token", csrf);
    expect(again.body.created.students).toBe(0);
    expect(again.body.created.teachers).toBe(0);
  });

  it("disabling an account cuts its live session and blocks new logins", async () => {
    const admin = await loginAs(fx.admin.email);
    const student = await loginAs(fx.studentUser.email);

    const res = await admin.agent
      .patch(`/api/admin/users/${fx.studentUser._id}/status`)
      .set("Origin", ORIGIN).set("X-CSRF-Token", admin.csrf)
      .send({ status: "disabled" });
    expect(res.status).toBe(200);

    const me = await student.agent.get("/api/auth/me").set("Origin", ORIGIN);
    expect(me.status).toBe(401);

    const relogin = await request(app).post("/api/auth/login").set("Origin", ORIGIN)
      .send({ email: fx.studentUser.email, password: TEST_PASSWORD });
    expect(relogin.status).toBe(403);

    const enable = await admin.agent
      .patch(`/api/admin/users/${fx.studentUser._id}/status`)
      .set("Origin", ORIGIN).set("X-CSRF-Token", admin.csrf)
      .send({ status: "active" });
    expect(enable.body.user.status).toBe("active");
  });

  it("refuses an admin changing his own status", async () => {
    const { agent, csrf } = await loginAs(fx.admin.email);
    const res = await agent.patch(`/api/admin/users/${fx.admin._id}/status`)
      .set("Origin", ORIGIN).set("X-CSRF-Token", csrf).send({ status: "disabled" });
    expect(res.status).toBe(400);
  });

  it("refuses to change a role through the status route (mass assignment)", async () => {
    const { agent, csrf } = await loginAs(fx.admin.email);
    const res = await agent.patch(`/api/admin/users/${fx.studentUser._id}/status`)
      .set("Origin", ORIGIN).set("X-CSRF-Token", csrf).send({ status: "active", role: "admin" });
    expect(res.status).toBe(400);
    const user = await User.findById(fx.studentUser._id);
    expect(user.role).toBe("student");
  });

  it("refuses a malformed identifier in the URL", async () => {
    const { agent, csrf } = await loginAs(fx.admin.email);
    const res = await agent.patch("/api/admin/users/not-an-id/status")
      .set("Origin", ORIGIN).set("X-CSRF-Token", csrf).send({ status: "disabled" });
    expect(res.status).toBe(400);
  });
});