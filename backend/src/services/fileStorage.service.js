// =====================================================
// backend/src/services/fileStorage.service.js
// Private storage of uploaded files.
//  - files live in UPLOAD_DIR, which is NEVER served as static files
//  - the stored name is RANDOM and chosen here, never by the user
//  - every path is checked: nothing can point outside UPLOAD_DIR
//  - files are written with "wx" (never overwrite) and a restrictive mode
// =====================================================

import crypto from "node:crypto";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { env } from "../config/env.js";
import { UPLOAD_CONFIG } from "../config/uploads.js";
import { AppError } from "../utils/AppError.js";

// ---------- CONFIGURATION ----------
const EXTENSIONS = Object.values(UPLOAD_CONFIG.FILE_TYPES).map((type) => type.extension);
// 32 hexadecimal characters + an approved extension, nothing else
const STORED_NAME = new RegExp(`^[a-f0-9]{32}\\.(${EXTENSIONS.join("|")})$`);
// The only characters allowed in the name proposed to the browser
const DOWNLOAD_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
// -----------------------------------

// The full path of a stored file, after checking the name. Throws on anything odd.
export function resolveStoredPath(storedName) {
  if (typeof storedName !== "string" || !STORED_NAME.test(storedName)) {
    throw new Error("Invalid stored file name.");
  }
  const root = path.resolve(env.UPLOAD_DIR);
  // Files are spread in sub-folders named after the first 2 characters
  const fullPath = path.resolve(root, storedName.slice(0, 2), storedName);
  if (!fullPath.startsWith(root + path.sep)) {
    throw new Error("Stored path escapes the storage folder.");
  }
  return fullPath;
}

// Saves a file under a new random name and returns that name
export async function saveFile(buffer, extension) {
  if (!EXTENSIONS.includes(extension)) throw new Error("Unsupported extension.");

  const storedName = `${crypto.randomBytes(16).toString("hex")}.${extension}`;
  const fullPath = resolveStoredPath(storedName);
  await fs.mkdir(path.dirname(fullPath), { recursive: true, mode: 0o700 });
  await fs.writeFile(fullPath, buffer, { flag: "wx", mode: 0o600 });
  return storedName;
}

// Deletes a stored file (no error if it is already gone)
export async function deleteFile(storedName) {
  try {
    await fs.unlink(resolveStoredPath(storedName));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

// SHA-256 fingerprint of a stored file, read from the disk
export function hashStoredFile(storedName) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = createReadStream(resolveStoredPath(storedName));
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

// Integrity check: is the file on the disk still the one that was uploaded?
export async function verifyStoredFile(storedName, expectedSha256) {
  try {
    return (await hashStoredFile(storedName)) === expectedSha256;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

// Sends a stored file to the browser as a DOWNLOAD.
// The caller must already have checked that the user may read this file.
//  - attachment: the browser saves the file, it does not run it
//  - nosniff: the browser must not guess another type
//  - no-store: no copy is kept in caches
export async function sendStoredFile(res, { storedName, downloadName, mime }) {
  if (!DOWNLOAD_NAME.test(downloadName)) throw new Error("Unsafe download name.");
  const fullPath = resolveStoredPath(storedName);

  let stats;
  try {
    stats = await fs.stat(fullPath);
  } catch (error) {
    if (error.code === "ENOENT") {
      console.error(`[STORAGE] File missing on disk: ${storedName}`);
      throw new AppError("File not found.", 404);
    }
    throw error;
  }

  res.set({
    "Content-Type": mime,
    "Content-Length": String(stats.size),
    "Content-Disposition": `attachment; filename="${downloadName}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });

  await new Promise((resolve) => {
    const stream = createReadStream(fullPath);
    stream.on("error", (error) => {
      console.error("[STORAGE] Read error:", error.message);
      res.destroy(error);
      resolve();
    });
    res.on("close", resolve);
    stream.pipe(res);
  });
}