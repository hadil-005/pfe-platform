// =====================================================
// backend/tests/securityHeaders.test.js
// Headers, CORS, and the classic attacks seen from the outside:
// operators and duplicated parameters, prototype pollution, oversized or
// malformed bodies, private files, forged cookies.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

let fx;
let admin;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));
});

describe("Security headers", () => {
  const check = (res) => {
    const h = res.headers;
    expect(h["content-security-policy"]).toContain("default-src 'none'");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(Number(/max-age=(\d+)/.exec(h["strict-transport-security"])?.[1])).toBeGreaterThanOrEqual(31536000);
    expect(h["strict-transport-security"]).toContain("includeSubDomains");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["permissions-policy"]).toContain("microphone=()");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("no-referrer");
    expect(h["cross-origin-opener-policy"]).toBe("same-origin");
    expect(h["cache-control"]).toContain("no-store");
    expect(h["x-powered-by"]).toBeUndefined();
  };

  it("are sent on API answers, errors included", async () => {
    check(await request(app).get("/api/auth/me").set("Origin", ORIGIN));       // 401
    check(await request(app).get("/api/this-route-does-not-exist"));            // 404
    check(await admin.get("/api/admin/users?limit=101"));                       // 400
    check(await admin.get("/api/admin/dashboard"));                             // 200
  });

  it("keep private data out of caches on authenticated answers", async () => {
    const res = await admin.get("/api/admin/users");
    expect(res.headers["cache-control"]).toContain("no-store");
  });
});

describe("CORS", () => {
  it("answers the front-end origin and nobody else", async () => {
    const good = await request(app).options("/api/auth/me")
      .set("Origin", ORIGIN).set("Access-Control-Request-Method", "GET");
    expect(good.headers["access-control-allow-origin"]).toBe(ORIGIN);

    for (const origin of ["https://evil.example", "http://localhost:9999", "null"]) {
      const res = await request(app).options("/api/auth/me")
        .set("Origin", origin).set("Access-Control-Request-Method", "GET");
      expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    }
  });
});

describe("Injection and malformed input", () => {
  it("refuses operators in a login and never issues a session", async () => {
    const attempts = [
      { email: { $ne: null }, password: { $ne: null } },
      { email: { $gt: "" }, password: "x" },
      { email: [fx.admin.email], password: ["x"] },
      { email: fx.admin.email, password: { $regex: ".*" } },
    ];
    for (const body of attempts) {
      const res = await request(app).post("/api/auth/login").set("Origin", ORIGIN).send(body);
      expect([400, 401]).toContain(res.status);
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
  });

  it("refuses operators and duplicated parameters in the query string", async () => {
    for (const query of [
      "role[$ne]=admin", "status=pending&status=active", "q[$regex]=.*", "$where=1", "limit[$gt]=0",
    ]) {
      expect((await admin.get(`/api/admin/users?${query}`)).status, query).toBe(400);
    }
  });

  it("ignores prototype pollution", async () => {
    const res = await request(app).post("/api/auth/login").set("Origin", ORIGIN)
      .set("Content-Type", "application/json")
      .send('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"email":"a@b.co","password":"x"}');
    expect([400, 401]).toContain(res.status);
    expect({}.polluted).toBeUndefined();
  });

  it("refuses a body that is too large without leaking anything", async () => {
    const res = await request(app).post("/api/auth/login").set("Origin", ORIGIN)
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ email: "a@b.co", password: "x".repeat(2 * 1024 * 1024) }));
    expect([400, 413]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toMatch(/PayloadTooLarge|entity\.too\.large|node_modules/i);
  });

  it("answers a malformed JSON body with a plain 400", async () => {
    const res = await request(app).post("/api/auth/login").set("Origin", ORIGIN)
      .set("Content-Type", "application/json").send("{bad json");
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|Unexpected token|node_modules|\bat \w+/);
  });

  it("answers an unknown route with a plain 404 that reveals nothing", async () => {
    const res = await request(app).get("/api/nothing/here");
    expect(res.status).toBe(404);
    expect(Object.keys(res.body).sort()).toEqual(["message", "status"]);
  });

  it("does not accept a forged session cookie", async () => {
    const res = await request(app).get("/api/auth/me").set("Origin", ORIGIN)
      .set("Cookie", "pfe_session=forged; session=forged; sid=forged");
    expect(res.status).toBe(401);
  });
});

describe("Private files", () => {
  it("are never served as static files", async () => {
    for (const url of ["/uploads/a.pdf", "/storage/uploads/a.pdf", "/backend/storage/uploads/a.pdf", "/.env", "/backend/.env", "/package.json"]) {
      expect((await request(app).get(url)).status, url).toBe(404);
    }
  });
});