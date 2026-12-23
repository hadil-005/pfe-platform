// =====================================================
// backend/src/config/env.js
// Reads the settings from the environment (.env file in
// development, real environment variables in production) and
// REFUSES TO START if something essential is missing.
// =====================================================

import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------- CONFIGURATION ----------
const REQUIRED_VARIABLES = ["MONGODB_URI", "SESSION_SECRET", "CLIENT_ORIGINS"];
const MIN_SECRET_LENGTH = 32;
const DEFAULT_PORT = 5000;
const DEFAULT_UPLOAD_DIR = "storage/uploads";
const DEFAULT_MAX_UPLOAD_MB = 25;
const DEFAULT_CLAMAV_PORT = 3310;
const DEFAULT_SMTP_PORT = 587;
// -----------------------------------

const missing = REQUIRED_VARIABLES.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  console.error(`[CONFIG] Missing environment variables: ${missing.join(", ")}`);
  console.error("[CONFIG] Copy backend/.env.example to backend/.env and fill it in.");
  process.exit(1);
}

if (process.env.SESSION_SECRET.length < MIN_SECRET_LENGTH) {
  console.error(`[CONFIG] SESSION_SECRET must be at least ${MIN_SECRET_LENGTH} characters long.`);
  process.exit(1);
}

// "true" / "yes" / "1" -> true
const flag = (name, fallback = false) => {
  const value = (process.env[name] ?? "").trim().toLowerCase();
  return value === "" ? fallback : ["1", "true", "yes"].includes(value);
};

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  isProduction: process.env.NODE_ENV === "production",
  isTest: process.env.NODE_ENV === "test",
  PORT: Number(process.env.PORT) || DEFAULT_PORT,
  MONGODB_URI: process.env.MONGODB_URI.trim(),
  SESSION_SECRET: process.env.SESSION_SECRET,
  // Origins allowed to call the API (the first one is also used in the links sent by e-mail)
  CLIENT_ORIGINS: process.env.CLIENT_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean),

  // Uploaded files (Day 17). Never inside a folder that the web server publishes.
  UPLOAD_DIR: path.resolve(backendRoot, process.env.UPLOAD_DIR?.trim() || DEFAULT_UPLOAD_DIR),
  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB) || DEFAULT_MAX_UPLOAD_MB,
  CLAMAV_HOST: (process.env.CLAMAV_HOST || "").trim(),   // empty = no antivirus
  CLAMAV_PORT: Number(process.env.CLAMAV_PORT) || DEFAULT_CLAMAV_PORT,

  // E-mail (Day 29). In development the e-mails are printed in the terminal instead.
  SMTP_HOST: (process.env.SMTP_HOST || "").trim(),
  SMTP_PORT: Number(process.env.SMTP_PORT) || DEFAULT_SMTP_PORT,
  SMTP_SECURE: flag("SMTP_SECURE"),                      // true = encrypted from the start (port 465)
  SMTP_REQUIRE_TLS: flag("SMTP_REQUIRE_TLS", true),      // refuse to send without encryption
  SMTP_USER: (process.env.SMTP_USER || "").trim(),
  SMTP_PASS: process.env.SMTP_PASS || "",
  MAIL_FROM: (process.env.MAIL_FROM || "").trim(),

  // Local rehearsal of a production setup (https://localhost, no real mail server).
  // NEVER true on a real server: the production check says so at every start.
  REHEARSAL: flag("REHEARSAL"),
};