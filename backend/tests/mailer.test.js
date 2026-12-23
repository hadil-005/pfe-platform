// =====================================================
// backend/tests/mailer.test.js
// The mailer: nothing is sent in development, and in production the connection
// is encrypted, authenticated and cannot read files. The SMTP library is replaced
// by a fake that records what it receives.
// =====================================================

import { describe, it, expect, vi } from "vitest";
import { createMailer, buildTransportOptions, isMailConfigured } from "../src/utils/mailer.js";

const production = Object.freeze({
  isProduction: true,
  SMTP_HOST: "smtp.example.org", SMTP_PORT: 587, SMTP_SECURE: false, SMTP_REQUIRE_TLS: true,
  SMTP_USER: "mailer", SMTP_PASS: "pass-123", MAIL_FROM: "PFE <no-reply@example.org>",
});
const message = { to: "student@example.org", subject: "Hello", text: "Your link: https://x/activate?token=abc" };

function fake() {
  const send = vi.fn().mockResolvedValue({});
  const verify = vi.fn().mockResolvedValue(true);
  const create = vi.fn(() => ({ sendMail: send, verify }));
  return { send, verify, create };
}

describe("Mailer in development", () => {
  it("prints the message and never opens a connection", async () => {
    const { create } = fake();
    const log = vi.fn();
    await createMailer({ config: { ...production, isProduction: false }, createTransport: create, log }).sendMail(message);
    expect(create).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("student@example.org");
  });
});

describe("Mailer in production", () => {
  it("sends through SMTP with the configured sender, and reuses the connection", async () => {
    const { send, create } = fake();
    const mailer = createMailer({ config: production, createTransport: create });
    await mailer.sendMail(message);
    await mailer.sendMail(message);
    expect(create).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toEqual({ from: production.MAIL_FROM, ...message });
  });

  it("asks for encryption, a recent TLS version, authentication, and forbids reading files or addresses", () => {
    expect(buildTransportOptions(production)).toMatchObject({
      host: "smtp.example.org", port: 587, secure: false, requireTLS: true,
      auth: { user: "mailer", pass: "pass-123" },
      tls: { minVersion: "TLSv1.2" },
      disableFileAccess: true, disableUrlAccess: true,
    });
  });

  it("does not demand an upgrade on port 465 (already encrypted), nor when told not to", () => {
    expect(buildTransportOptions({ ...production, SMTP_PORT: 465, SMTP_SECURE: true })).toMatchObject({ secure: true, requireTLS: false });
    expect(buildTransportOptions({ ...production, SMTP_REQUIRE_TLS: false }).requireTLS).toBe(false);
  });

  it("sends no login when no user is configured", () => {
    expect(buildTransportOptions({ ...production, SMTP_USER: "" })).not.toHaveProperty("auth");
  });

  it("refuses to send when mail is not configured", async () => {
    const { create } = fake();
    const mailer = createMailer({ config: { ...production, SMTP_HOST: "" }, createTransport: create });
    await expect(mailer.sendMail(message)).rejects.toThrow(/not configured/);
    expect(create).not.toHaveBeenCalled();
    expect(isMailConfigured({ SMTP_HOST: "x", MAIL_FROM: "" })).toBe(false);
  });

  it("lets a sending error through, so the caller can log and carry on", async () => {
    const { send, create } = fake();
    send.mockRejectedValueOnce(Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" }));
    await expect(createMailer({ config: production, createTransport: create }).sendMail(message)).rejects.toThrow("connection refused");
  });

  it("verifies the connection without sending anything", async () => {
    const { send, verify, create } = fake();
    expect(await createMailer({ config: production, createTransport: create }).verify()).toBe(true);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });
});