// =====================================================
// backend/tests/productionCheck.test.js
// The rules that stop the server from starting with an unsafe configuration.
// =====================================================

import { describe, it, expect } from "vitest";
import { findProductionProblems } from "../src/config/productionCheck.js";

const good = Object.freeze({
  REHEARSAL: false,
  SESSION_SECRET: "0123456789abcdef".repeat(4),
  CLIENT_ORIGINS: ["https://pfe.univ-exemple.dz"],
  MONGODB_URI: "mongodb://pfe_app:0123abcd@mongo:27017/pfe?authSource=pfe",
  SMTP_HOST: "smtp.univ-exemple.dz",
  SMTP_SECURE: false,
  SMTP_REQUIRE_TLS: true,
  MAIL_FROM: "PFE <no-reply@univ-exemple.dz>",
  CLAMAV_HOST: "clamav",
  MAX_UPLOAD_MB: 25,
});
const check = (changes) => findProductionProblems({ ...good, ...changes });

describe("Production configuration check", () => {
  it("accepts a correct configuration, with nothing to say", () => {
    expect(check({})).toEqual({ errors: [], warnings: [] });
  });

  it("refuses a short or placeholder session secret", () => {
    expect(check({ SESSION_SECRET: "a".repeat(47) }).errors.join()).toMatch(/SESSION_SECRET/);
    expect(check({ SESSION_SECRET: "change-me-".repeat(6) }).errors.join()).toMatch(/placeholder/);
    expect(check({ SESSION_SECRET: "my-secret-password-".repeat(4) }).errors).not.toEqual([]);
  });

  it("refuses a public address that is not https, is local, or is a wildcard", () => {
    expect(check({ CLIENT_ORIGINS: ["http://pfe.univ-exemple.dz"] }).errors.join()).toMatch(/https/);
    expect(check({ CLIENT_ORIGINS: ["https://localhost"] }).errors.join()).toMatch(/this machine/);
    expect(check({ CLIENT_ORIGINS: ["https://127.0.0.1"] }).errors).not.toEqual([]);
    expect(check({ CLIENT_ORIGINS: ["https://*.univ-exemple.dz"] }).errors.join()).toMatch(/wildcard/);
  });

  it("refuses a database without authentication or with an administrator account", () => {
    expect(check({ MONGODB_URI: "mongodb://mongo:27017/pfe" }).errors.join()).toMatch(/authentication/);
    for (const user of ["root", "admin", "pfe_admin", "ROOT"]) {
      const uri = `mongodb://${user}:secret123@mongo:27017/pfe`;
      expect(check({ MONGODB_URI: uri }).errors.join(), user).toMatch(/restricted account/);
    }
    expect(check({ MONGODB_URI: "mongodb+srv://pfe_app:abc@cluster.example.net/pfe" }).errors).toEqual([]);
  });

  it("refuses a missing mail configuration, and mail that would travel unencrypted", () => {
    expect(check({ SMTP_HOST: "" }).errors.join()).toMatch(/SMTP_HOST/);
    expect(check({ MAIL_FROM: "" }).errors.join()).toMatch(/MAIL_FROM/);
    expect(check({ SMTP_REQUIRE_TLS: false }).errors.join()).toMatch(/without encryption/);
    expect(check({ SMTP_REQUIRE_TLS: false, SMTP_SECURE: true }).errors).toEqual([]); // port 465 is encrypted from the start
  });

  it("only warns about the antivirus and oversized uploads", () => {
    const result = check({ CLAMAV_HOST: "", MAX_UPLOAD_MB: 200 });
    expect(result.errors).toEqual([]);
    expect(result.warnings.join()).toMatch(/NOT scanned/);
    expect(result.warnings.join()).toMatch(/MAX_UPLOAD_MB/);
  });

  it("turns the checks that cannot hold on a laptop into warnings in rehearsal mode, and says so", () => {
    const rehearsal = check({
      REHEARSAL: true, CLIENT_ORIGINS: ["https://localhost"], SMTP_REQUIRE_TLS: false,
    });
    expect(rehearsal.errors).toEqual([]);
    expect(rehearsal.warnings[0]).toMatch(/REHEARSAL/);
    expect(rehearsal.warnings.length).toBeGreaterThanOrEqual(3);
  });

  it("keeps the hard errors even in rehearsal mode", () => {
    const result = check({ REHEARSAL: true, SESSION_SECRET: "short", MONGODB_URI: "mongodb://root:x@mongo/pfe" });
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });
});