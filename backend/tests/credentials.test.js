// =====================================================
// backend/tests/credentials.test.js
// Account activation and password reset.
// The mailer is replaced by a fake that records the emails, so the
// test can read the token that would have been emailed.
// =====================================================

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";

vi.mock("../src/utils/mailer.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
}));

import { sendMail } from "../src/utils/mailer.js";
import app from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { User } from "../src/models/index.js";
import { ROLES, USER_STATUS } from "../src/config/constants.js";
import { resetDatabase, createFixtures, loginAs, TEST_PASSWORD, ORIGIN } from "./helpers.js";

let fx;
const NEW_PASSWORD = "A-Strong-Passphrase-42";

const post = (url, body) => request(app).post(url).set("Origin", ORIGIN).send(body);

// Reads the token from the last email "sent"
function tokenFromLastMail() {
  const { text } = sendMail.mock.calls.at(-1)[0];
  return text.match(/token=([A-Za-z0-9_-]+)/)[1];
}

// Creates the pending account of the student that has none yet
async function createPendingAccount() {
  return User.create({
    email: fx.studentWithoutAccount.email,
    role: ROLES.STUDENT,
    student: fx.studentWithoutAccount._id,
    status: USER_STATUS.PENDING,
  });
}

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });
beforeEach(async () => {
  await resetDatabase();
  fx = await createFixtures();
  sendMail.mockClear();
});

describe("Account activation", () => {
  it("activates a pending account with the emailed link, then allows login", async () => {
    await createPendingAccount();
    const request1 = await post("/api/auth/request-activation", { email: fx.studentWithoutAccount.email });
    expect(request1.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);

    const activate = await post("/api/auth/activate", { token: tokenFromLastMail(), password: NEW_PASSWORD });
    expect(activate.status).toBe(200);

    const login = await post("/api/auth/login", { email: fx.studentWithoutAccount.email, password: NEW_PASSWORD });
    expect(login.status).toBe(200);
  });

  it("answers identically for a known and an unknown email", async () => {
    await createPendingAccount();
    const known = await post("/api/auth/request-activation", { email: fx.studentWithoutAccount.email });
    const unknown = await post("/api/auth/request-activation", { email: "nobody@test.local" });
    expect(known.status).toBe(unknown.status);
    expect(known.body).toEqual(unknown.body);
  });

  it("does not send a second email within the cooldown (anti email-bombing)", async () => {
    await createPendingAccount();
    await post("/api/auth/request-activation", { email: fx.studentWithoutAccount.email });
    await post("/api/auth/request-activation", { email: fx.studentWithoutAccount.email });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("makes the link single-use", async () => {
    await createPendingAccount();
    await post("/api/auth/request-activation", { email: fx.studentWithoutAccount.email });
    const token = tokenFromLastMail();
    expect((await post("/api/auth/activate", { token, password: NEW_PASSWORD })).status).toBe(200);
    expect((await post("/api/auth/activate", { token, password: "Another-Passphrase-77" })).status).toBe(400);
  });

  it("refuses an expired link and keeps the account pending", async () => {
    await createPendingAccount();
    await post("/api/auth/request-activation", { email: fx.studentWithoutAccount.email });
    const token = tokenFromLastMail();
    await User.updateOne(
      { email: fx.studentWithoutAccount.email },
      { $set: { activationExpiresAt: new Date(Date.now() - 1000) } }
    );
    const res = await post("/api/auth/activate", { token, password: NEW_PASSWORD });
    expect(res.status).toBe(400);
    const user = await User.findOne({ email: fx.studentWithoutAccount.email });
    expect(user.status).toBe("pending");
  });

  it("refuses weak, common and email-based passwords", async () => {
    await createPendingAccount();
    await post("/api/auth/request-activation", { email: fx.studentWithoutAccount.email });
    const token = tokenFromLastMail();
    expect((await post("/api/auth/activate", { token, password: "short" })).status).toBe(400);
    expect((await post("/api/auth/activate", { token, password: "password123" })).status).toBe(400);
    expect((await post("/api/auth/activate", { token, password: "student2-secret-99" })).status).toBe(400);
  });

  it("refuses a made-up token", async () => {
    const res = await post("/api/auth/activate", { token: "a".repeat(43), password: NEW_PASSWORD });
    expect(res.status).toBe(400);
  });
});

describe("Password reset", () => {
  it("resets the password, logs out old sessions and invalidates the old password", async () => {
    const oldSession = await loginAs(fx.studentUser.email);

    await post("/api/auth/forgot-password", { email: fx.studentUser.email });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const reset = await post("/api/auth/reset-password", { token: tokenFromLastMail(), password: NEW_PASSWORD });
    expect(reset.status).toBe(200);

    const me = await oldSession.agent.get("/api/auth/me").set("Origin", ORIGIN);
    expect(me.status).toBe(401);
    expect((await post("/api/auth/login", { email: fx.studentUser.email, password: TEST_PASSWORD })).status).toBe(401);
    expect((await post("/api/auth/login", { email: fx.studentUser.email, password: NEW_PASSWORD })).status).toBe(200);
  });

  it("sends nothing for an unknown email but answers the same", async () => {
    const unknown = await post("/api/auth/forgot-password", { email: "nobody@test.local" });
    const known = await post("/api/auth/forgot-password", { email: fx.studentUser.email });
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(sendMail).toHaveBeenCalledTimes(1); // only the known one
  });

  it("sends nothing for a disabled account", async () => {
    await User.updateOne({ _id: fx.studentUser._id }, { $set: { status: "disabled" } });
    await post("/api/auth/forgot-password", { email: fx.studentUser.email });
    expect(sendMail).not.toHaveBeenCalled();
  });
});