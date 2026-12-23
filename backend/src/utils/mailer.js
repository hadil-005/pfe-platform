// =====================================================
// backend/src/utils/mailer.js
// Sends the e-mails of the platform (activation, password reset...).
//  - development: the e-mail is PRINTED in the terminal, nothing is sent
//  - production : real SMTP, encrypted (STARTTLS or TLS), TLS 1.2 minimum
// The message text can contain a one-time link: it is never logged.
// createMailer() takes its settings as arguments so it can be tested.
// =====================================================

import nodemailer from "nodemailer";
import { env } from "../config/env.js";

// ---------- CONFIGURATION ----------
const CONNECTION_TIMEOUT_MS = 10_000;
const SOCKET_TIMEOUT_MS = 20_000;
const MAX_CONNECTIONS = 3;
// -----------------------------------

export const isMailConfigured = (config = env) => Boolean(config.SMTP_HOST && config.MAIL_FROM);

export function buildTransportOptions(config = env) {
  return {
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    // On the usual port 587 the connection starts in clear text and is then upgraded:
    // requireTLS forbids carrying on if the server does not offer the upgrade.
    requireTLS: !config.SMTP_SECURE && config.SMTP_REQUIRE_TLS,
    ...(config.SMTP_USER ? { auth: { user: config.SMTP_USER, pass: config.SMTP_PASS } } : {}),
    tls: { minVersion: "TLSv1.2" },
    pool: true,
    maxConnections: MAX_CONNECTIONS,
    connectionTimeout: CONNECTION_TIMEOUT_MS,
    greetingTimeout: CONNECTION_TIMEOUT_MS,
    socketTimeout: SOCKET_TIMEOUT_MS,
    // A message can never make the server read a local file or a web address
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

export function createMailer({
  config = env,
  createTransport = nodemailer.createTransport,
  log = console.log,
} = {}) {
  let transport = null;
  const getTransport = () => {
    if (!isMailConfigured(config)) {
      throw new Error("Mail is not configured: SMTP_HOST and MAIL_FROM are required.");
    }
    transport ??= createTransport(buildTransportOptions(config));
    return transport;
  };

  return {
    async sendMail({ to, subject, text }) {
      if (!config.isProduction) {
        log(`\n[MAIL - development only, nothing is sent]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
        return;
      }
      await getTransport().sendMail({ from: config.MAIL_FROM, to, subject, text });
    },
    // Checks the connection and the login without sending anything
    async verify() {
      if (!config.isProduction) return true;
      return getTransport().verify();
    },
  };
}

const mailer = createMailer();
export const sendMail = (message) => mailer.sendMail(message);
export const verifyMailTransport = () => mailer.verify();