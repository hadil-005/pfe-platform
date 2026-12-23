// =====================================================
// backend/tests/adminBootstrap.test.js
// Creating the first administrator from the command line: password rules,
// duplicates, storage (never in clear text), audit, and a real login.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { User, AuditLog } from "../src/models/index.js";
import { createAdminAccount, adminPasswordProblems } from "../src/services/adminBootstrap.service.js";
import { resetDatabase, ORIGIN } from "./helpers.js";

const STRONG = "Correct-Horse-Battery-42";

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => { await resetDatabase(); });

describe("Password rules for an administrator", () => {
  it("accepts a strong password, a long passphrase, and a 12-character mix", () => {
    expect(adminPasswordProblems(STRONG, "boss@univ.dz")).toEqual([]);
    expect(adminPasswordProblems("tout est bien dans le meilleur des mondes", "boss@univ.dz")).toEqual([]);
    expect(adminPasswordProblems("Abcdef-12345", "boss@univ.dz")).toEqual([]);
  });

  it("refuses short, uniform, personal and very common passwords", () => {
    const refused = [
      "Short-1!",                       // too short
      "abcdefgh1234",                   // 12 characters but only 2 kinds
      "Marie.Curie-2026!",              // contains the first part of the address
      "Password-2026-XyZ",              // begins with a very common word
      "Admin@2026-Secure",              // begins with a very common word
      "x".repeat(129) + "A1!",          // too long
    ];
    for (const password of refused) {
      expect(adminPasswordProblems(password, "marie.curie@univ.dz").length, password).toBeGreaterThan(0);
    }
  });
});

describe("createAdminAccount", () => {
  it("creates an active administrator whose password is stored hashed, and audits it", async () => {
    const created = await createAdminAccount({ email: "  Boss@Univ.DZ ", password: STRONG });
    expect(created.email).toBe("boss@univ.dz");

    const user = await User.findById(created.id).select("+passwordHash");
    expect(user).toMatchObject({ role: "admin", status: "active" });
    expect(user.student).toBeUndefined();
    expect(user.teacher).toBeUndefined();
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.passwordHash).not.toContain(STRONG);

    const log = await AuditLog.findOne({ action: "account.admin_created" }).lean();
    expect(log.outcome).toBe("success");
    expect(JSON.stringify(log)).not.toContain(STRONG);
  });

  it("creates an account that can really log in", async () => {
    await createAdminAccount({ email: "boss@univ.dz", password: STRONG });
    const res = await request(app).post("/api/auth/login").set("Origin", ORIGIN)
      .send({ email: "boss@univ.dz", password: STRONG });
    expect(res.status).toBe(200);
  });

  it("refuses a weak password and an invalid e-mail, and creates nothing", async () => {
    await expect(createAdminAccount({ email: "boss@univ.dz", password: "short" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(createAdminAccount({ email: "not-an-email", password: STRONG })).rejects.toMatchObject({ statusCode: 400 });
    await expect(createAdminAccount({ email: "", password: STRONG })).rejects.toMatchObject({ statusCode: 400 });
    expect(await User.countDocuments({ email: /boss|not-an-email/ })).toBe(0);
  });

  it("refuses an e-mail that already has an account, whatever the capitals", async () => {
    await createAdminAccount({ email: "boss@univ.dz", password: STRONG });
    for (const email of ["boss@univ.dz", "BOSS@univ.dz"]) {
      await expect(createAdminAccount({ email, password: "Another-Strong-Pass-77" })).rejects.toMatchObject({ statusCode: 409 });
    }
    expect(await User.countDocuments({ email: "boss@univ.dz" })).toBe(1);
  });
});