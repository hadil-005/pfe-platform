// =====================================================
// backend/src/scripts/mailTest.js
// npm run mail:test -- you@example.com
// Checks the mail server connection, then sends one test message.
// =====================================================

import { sendMail, verifyMailTransport } from "../utils/mailer.js";

const to = process.argv[2];
if (!to) {
  console.error("Usage: npm run mail:test -- address@example.com");
  process.exit(1);
}

try {
  await verifyMailTransport();
  console.log("[MAIL] Connection and login accepted.");
  await sendMail({
    to,
    subject: "PFE platform: test message",
    text: "If you can read this, the platform can send e-mails.",
  });
  console.log(`[MAIL] Test message handed to the mail server for ${to}.`);
  process.exit(0);
} catch (error) {
  console.error(`[MAIL] Failed: ${error.code ?? ""} ${error.message}`);
  process.exit(1);
}