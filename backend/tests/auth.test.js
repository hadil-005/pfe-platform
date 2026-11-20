// =====================================================
// backend/tests/auth.test.js
// Login, sessions, brute-force protection, injection, audit.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { User, Session, AuditLog } from "../src/models/index.js";
import { resetDatabase, createFixtures, loginAs, TEST_PASSWORD, ORIGIN } from "./helpers.js";

let fx;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
});

const login = (body) => request(app).post("/api/auth/login").set("Origin", ORIGIN).send(body);

describe("Authentication", () => {
  it("logs in and sets an HttpOnly, SameSite cookie without leaking secrets", async () => {
    const res = await login({ email: fx.admin.email, password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("admin");
    expect(typeof res.body.csrfToken).toBe("string");
    const cookie = res.headers["set-cookie"].join(";");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("gives the SAME error for a wrong password and an unknown email", async () => {
    const wrongPassword = await login({ email: fx.admin.email, password: "not-the-password" });
    const unknownEmail = await login({ email: "nobody@test.local", password: "not-the-password" });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  it("refuses NoSQL injection payloads", async () => {
    const res = await login({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
  });

  it("refuses unknown fields such as a self-assigned role", async () => {
    const res = await login({ email: fx.studentUser.email, password: TEST_PASSWORD, role: "admin" });
    expect(res.status).toBe(400);
  });

  it("locks the account after 5 wrong passwords, even for the right password", async () => {
    for (let i = 0; i < 5; i++) {
      await login({ email: fx.studentUser.email, password: "wrong-password-1" });
    }
    const res = await login({ email: fx.studentUser.email, password: TEST_PASSWORD });
    expect(res.status).toBe(429);
    const user = await User.findById(fx.studentUser._id);
    expect(user.lockUntil).toBeTruthy();
  });

  it("requires a session for /me", async () => {
    const res = await request(app).get("/api/auth/me").set("Origin", ORIGIN);
    expect(res.status).toBe(401);
  });

  it("refuses logout without the CSRF token, accepts it with, then kills the session", async () => {
    const { agent, csrf } = await loginAs(fx.admin.email);

    const withoutToken = await agent.post("/api/auth/logout").set("Origin", ORIGIN);
    expect(withoutToken.status).toBe(403);

    const fromEvilSite = await agent.post("/api/auth/logout").set("Origin", "http://evil.com").set("X-CSRF-Token", csrf);
    expect(fromEvilSite.status).toBe(403);

    const proper = await agent.post("/api/auth/logout").set("Origin", ORIGIN).set("X-CSRF-Token", csrf);
    expect(proper.status).toBe(200);

    const afterLogout = await agent.get("/api/auth/me").set("Origin", ORIGIN);
    expect(afterLogout.status).toBe(401);
  });

  it("expires a session after the idle time", async () => {
    const { agent } = await loginAs(fx.admin.email);
    await Session.updateMany({}, { lastActivityAt: new Date(Date.now() - 31 * 60 * 1000) });
    const res = await agent.get("/api/auth/me").set("Origin", ORIGIN);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/expired/i);
  });

  it("audits failed logins without ever storing the password", async () => {
    await login({ email: fx.admin.email, password: "not-the-password" });
    const logs = await AuditLog.find({ action: "auth.login", outcome: "failure" }).lean();
    expect(logs.length).toBe(1);
    expect(JSON.stringify(logs)).not.toContain("not-the-password");
  });
});