// =====================================================
// backend/src/scripts/uploadDemo.js
// Runs a local file through the upload pipeline and prints the verdict.
//   npm run upload:demo -- path/to/file.pdf
//   npm run upload:demo -- path/to/file.pdf --keep   (keep the stored copy)
// DEVELOPMENT ONLY.
// =====================================================

import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { processUpload } from "../services/upload.service.js";
import { deleteFile, resolveStoredPath } from "../services/fileStorage.service.js";

if (env.isProduction) {
  console.error("[DEMO] Refusing to run in production.");
  process.exit(1);
}

const [, , filePath, option] = process.argv;
if (!filePath) {
  console.log("Usage: npm run upload:demo -- path/to/file.pdf [--keep]");
  process.exit(1);
}

const buffer = await fs.readFile(filePath);
console.log(`\nFile: ${path.basename(filePath)} (${buffer.length} bytes)`);
console.log(`Limit: ${env.MAX_UPLOAD_MB} MB | Antivirus: ${env.CLAMAV_HOST ? "ON" : "off"}\n`);

try {
  const result = await processUpload({
    buffer, size: buffer.length, originalname: path.basename(filePath),
  });
  console.log("ACCEPTED");
  console.log(result);
  console.log(`\nStored as: ${resolveStoredPath(result.storedName)}`);

  if (option === "--keep") {
    console.log("(kept: delete the folder storage/uploads when you are done)");
  } else {
    await deleteFile(result.storedName);
    console.log("(the stored copy was deleted; use --keep to keep it)");
  }
} catch (error) {
  console.log(`REFUSED (${error.statusCode ?? "?"}, reason: ${error.reason ?? "unknown"}): ${error.message}`);
}