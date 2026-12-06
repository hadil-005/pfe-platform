// =====================================================
// backend/src/services/upload.service.js
// THE function every upload goes through. Order of the checks:
//   present > not empty > size > real type > PDF structure > antivirus
//   > SHA-256 > random name > private storage
// Nothing is written to the disk until every check has passed.
// Errors carry a "reason" (error.reason) that the route writes in the audit log.
// =====================================================

import crypto from "node:crypto";
import { UPLOAD_CONFIG } from "../config/uploads.js";
import { sanitizeOriginalName } from "../utils/fileNames.js";
import { saveFile } from "./fileStorage.service.js";
import { scanBuffer } from "./malwareScan.service.js";
import { detectFileType, inspectContent, rejectUpload } from "./uploadValidation.service.js";

// file: the object produced by multer ({ buffer, size, originalname })
// allowedTypes: which types this particular slot accepts (default: PDF only)
// scanner: tests only
export async function processUpload(
  file,
  { allowedTypes = UPLOAD_CONFIG.DEFAULT_ALLOWED_TYPES, scanner } = {}
) {
  if (!file || !file.buffer) throw rejectUpload("No file received.", 400, "no_file");

  const { buffer } = file;
  if (buffer.length === 0) throw rejectUpload("The file is empty.", 400, "empty_file");
  if (buffer.length > UPLOAD_CONFIG.MAX_BYTES) throw rejectUpload("File too large.", 413, "too_large");

  // The REAL type, from the content. The name and the declared type are ignored.
  const type = detectFileType(buffer);
  if (!type || !allowedTypes.includes(type)) {
    const accepted = allowedTypes.map((key) => UPLOAD_CONFIG.FILE_TYPES[key].label).join(", ");
    throw rejectUpload(`Unsupported file type. Accepted: ${accepted}.`, 415, "unsupported_type");
  }
  inspectContent(type, buffer);

  // Antivirus. If it is configured and cannot answer, the file is refused.
  let scan;
  try {
    scan = await scanBuffer(buffer, scanner);
  } catch (error) {
    console.error("[UPLOAD] Antivirus scan failed:", error.message);
    throw rejectUpload("The antivirus scan is unavailable. Please try again later.", 503, "scanner_unavailable");
  }
  if (!scan.clean) {
    console.warn(`[UPLOAD] Malware detected: ${scan.signature}`);
    throw rejectUpload("The file was rejected by the antivirus scan.", 422, "malware_detected");
  }

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const { extension, mime } = UPLOAD_CONFIG.FILE_TYPES[type];
  const storedName = await saveFile(buffer, extension);

  return {
    storedName,                                          // random, server-chosen
    type,
    mimeType: mime,                                      // from our table, not from the browser
    sizeBytes: buffer.length,
    sha256,
    originalName: sanitizeOriginalName(file.originalname), // display only
    scanned: scan.scanned,
  };
}