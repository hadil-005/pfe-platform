// =====================================================
// backend/src/utils/mailer.js
// Sends emails. For now (development) the email is only PRINTED
// in the server terminal. The real mail server (SMTP) is
// configured on Day 29 by changing ONLY this file.
// =====================================================

import { env } from "../config/env.js";

export async function sendMail({ to, subject, text }) {
  if (env.isProduction) {
    throw new Error("Mail transport is not configured yet (planned for Day 29).");
  }
  console.log(`\n[MAIL - development only]\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
}