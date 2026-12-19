// =====================================================
// backend/tests/adminAccounts.test.js
// Accounts management: search, counters, activation links sent by the
// administrator (one account, all pending accounts), cooldown, audit.
// The mailer is replaced by a fake that records the emails.
// =====================================================

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../src/utils/mailer.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
}));

import { sendMail } from "../src/utils/mailer.js";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { User, AuditLog } from "../src/models/index.js";
import { resetDatabase, createFixtures, loginAs, withSession, ORIGIN } from "./helpers.js";

const USERS = "/api/admin/users";
let fx;
let admin;

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  admin = withSession(await loginAs(fx.admin.email));
  sendMail.mockClear();
});

// Creates the missing accounts (2 pending: a student and a teacher)
async function provision() {
  const res = await admin.post("/api/admin/accounts/provision", {});
  expect(res.status).toBe(200);
}
const tokenFromLastMail = () => sendMail.mock.calls.at(-1)[0].text.match(/token=([A-Za-z0-9_-]+)/)[1];

describe("Listing and searching accounts", () => {
  it("returns the counters of the status tabs", async () => {
    await provision();
    const res = await admin.get(USERS);
    expect(res.status).toBe(200);
    expect(res.body.counts).toEqual({ active: 3, pending: 2, disabled: 0 });
    expect(res.body.total).toBe(5);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|TokenHash/);
  });

  it("searches names and e-mails without caring for accents or capitals", async () => {
    await provision();
    const search = async (q) => (await admin.get(`${USERS}?q=${encodeURIComponent(q)}`)).body;

    expect((await search("student2")).total).toBe(1);          // by name of the record
    expect((await search("TEACHER2@test")).total).toBe(1);     // by e-mail
    expect((await search("admin")).total).toBe(1);
    expect((await search("introuvable")).total).toBe(0);
    for (const text of ["(.*", ".*", "[a-z]+", "$ne"]) expect((await search(text)).total).toBe(0);
  });

  it("combines the search with the status and role filters, and paginates", async () => {
    await provision();
    expect((await admin.get(`${USERS}?status=pending`)).body.total).toBe(2);
    expect((await admin.get(`${USERS}?status=pending&role=student`)).body.total).toBe(1);
    expect((await admin.get(`${USERS}?q=test&role=teacher`)).body.total).toBe(2);
    const page = await admin.get(`${USERS}?limit=2&page=3`);
    expect(page.body.items).toHaveLength(1);
    expect(page.body.pages).toBe(3);
  });

  it("keeps refusing invalid parameters", async () => {
    for (const params of ["q=" + "x".repeat(101), "role=king", "status=zombie", "foo=1", "limit=101"]) {
      expect((await admin.get(`${USERS}?${params}`)).status).toBe(400);
    }
  });
});

describe("Sending an activation link to one account", () => {
  it("sends a link that really activates the account", async () => {
    await provision();
    const pending = await User.findOne({ email: fx.studentWithoutAccount.email });

    const res = await admin.post(`${USERS}/${pending._id}/send-activation`, {});
    expect(res.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0].to).toBe(fx.studentWithoutAccount.email);

    const activate = await request(app).post("/api/auth/activate").set("Origin", ORIGIN)
      .send({ token: tokenFromLastMail(), password: "A-Strong-Passphrase-42" });
    expect(activate.status).toBe(200);
    expect((await User.findById(pending._id)).status).toBe("active");
  });

  it("does not send a second link within the cooldown", async () => {
    await provision();
    const pending = await User.findOne({ email: fx.studentWithoutAccount.email });
    expect((await admin.post(`${USERS}/${pending._id}/send-activation`, {})).status).toBe(200);
    const again = await admin.post(`${USERS}/${pending._id}/send-activation`, {});
    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/sent recently/i);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("refuses an account that is not pending, unknown and malformed identifiers", async () => {
    await provision();
    expect((await admin.post(`${USERS}/${fx.studentUser._id}/send-activation`, {})).status).toBe(409);
    expect((await admin.post(`${USERS}/aaaaaaaaaaaaaaaaaaaaaaaa/send-activation`, {})).status).toBe(404);
    expect((await admin.post(`${USERS}/not-an-id/send-activation`, {})).status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("is reserved to administrators", async () => {
    await provision();
    const pending = await User.findOne({ email: fx.studentWithoutAccount.email });
    expect((await request(app).post(`${USERS}/${pending._id}/send-activation`).set("Origin", ORIGIN)).status).toBe(401);
    for (const email of [fx.teacherUser.email, fx.studentUser.email]) {
      const session = withSession(await loginAs(email));
      expect((await session.post(`${USERS}/${pending._id}/send-activation`, {})).status).toBe(403);
      expect((await session.post(`${USERS}/send-activation`, {})).status).toBe(403);
    }
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("records the send in the audit log without the link", async () => {
    await provision();
    const pending = await User.findOne({ email: fx.studentWithoutAccount.email });
    await admin.post(`${USERS}/${pending._id}/send-activation`, {});

    const log = await AuditLog.findOne({ action: "account.activation_sent" }).lean();
    expect(log.outcome).toBe("success");
    expect(String(log.actor)).toBe(String(fx.admin._id));
    expect(JSON.stringify(log)).not.toContain(tokenFromLastMail());
  });
});

describe("Sending the activation links to every pending account", () => {
  it("sends one link per pending account, and skips those already invited", async () => {
    await provision();
    const first = await admin.post(`${USERS}/send-activation`, {});
    expect(first.body).toMatchObject({ sent: 2, skipped: 0 });
    expect(sendMail).toHaveBeenCalledTimes(2);

    const second = await admin.post(`${USERS}/send-activation`, {});
    expect(second.body).toMatchObject({ sent: 0, skipped: 2 });
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it("does nothing when no account is pending, and audits the counts", async () => {
    const res = await admin.post(`${USERS}/send-activation`, {});
    expect(res.body).toMatchObject({ sent: 0, skipped: 0 });

    await provision();
    await admin.post(`${USERS}/send-activation`, {});
    const log = await AuditLog.findOne({ action: "account.activation_bulk", "details.sent": 2 }).lean();
    expect(log.details).toMatchObject({ sent: 2, skipped: 0 });
  });
});

describe("Account status", () => {
  it("cannot disable his own account, and a disabled account loses its sessions", async () => {
    expect((await admin.patch(`${USERS}/${fx.admin._id}/status`, { status: "disabled" })).status).toBe(400);

    const student = withSession(await loginAs(fx.studentUser.email));
    expect((await admin.patch(`${USERS}/${fx.studentUser._id}/status`, { status: "disabled" })).status).toBe(200);
    expect((await student.get("/api/auth/me")).status).toBe(401);
    expect((await admin.get(`${USERS}?status=disabled`)).body.total).toBe(1);
  });
});