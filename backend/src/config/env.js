// =====================================================
// backend/src/config/env.js
// Reads and validates environment variables (.env file).
// The rest of the app imports "env" from here; nobody
// else reads process.env directly.
// =====================================================

import "dotenv/config"; // loads backend/.env into process.env
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------- CONFIGURATION ----------
const REQUIRED_VARIABLES = [
  "MONGODB_URI",
  "SESSION_SECRET",
  "CLIENT_ORIGINS",
];
const MIN_SECRET_LENGTH = 32; // a short secret is easy to guess
const DEFAULT_UPLOAD_DIR = "storage/uploads"; // relative to the backend folder
const DEFAULT_MAX_UPLOAD_MB = 25;
const DEFAULT_CLAMAV_PORT = 3310;
// -----------------------------------

// Stop immediately if a variable is missing
for (const name of REQUIRED_VARIABLES) {
  if (!process.env[name]) {
    console.error(`[CONFIG ERROR] Missing variable in .env: ${name}`);
    process.exit(1);
  }
}

if (process.env.SESSION_SECRET.length < MIN_SECRET_LENGTH) {
  console.error(
    `[CONFIG ERROR] SESSION_SECRET must have at least ${MIN_SECRET_LENGTH} characters.`
  );
  process.exit(1);
}

const nodeEnv = process.env.NODE_ENV || "development";
// The "backend" folder (two levels above this file)
const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const env = {
  NODE_ENV: nodeEnv,
  isProduction: nodeEnv === "production",
  isTest: nodeEnv === "test",
  PORT: Number(process.env.PORT) || 5000,
  MONGODB_URI: process.env.MONGODB_URI,
  SESSION_SECRET: process.env.SESSION_SECRET,
  // "http://a.com,http://b.com" becomes ["http://a.com", "http://b.com"]
  CLIENT_ORIGINS: process.env.CLIENT_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),

  // Uploaded documents: a PRIVATE folder, never served directly to the web.
  UPLOAD_DIR: path.resolve(backendRoot, process.env.UPLOAD_DIR || DEFAULT_UPLOAD_DIR),
  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB) || DEFAULT_MAX_UPLOAD_MB,

  // Antivirus (ClamAV). Empty host = scanning switched off.
  CLAMAV_HOST: (process.env.CLAMAV_HOST || "").trim(),
  CLAMAV_PORT: Number(process.env.CLAMAV_PORT) || DEFAULT_CLAMAV_PORT,
};