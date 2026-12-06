// =====================================================
// backend/src/services/uploadValidation.service.js
// What a file REALLY is, decided from its content.
// The file name and the type declared by the browser are ignored.
// =====================================================

import { UPLOAD_CONFIG } from "../config/uploads.js";
import { AppError } from "../utils/AppError.js";

// An AppError carrying a short "reason" for the audit log
export function rejectUpload(message, statusCode, reason) {
  const error = new AppError(message, statusCode);
  error.reason = reason;
  return error;
}

// The real type, from the FIRST bytes of the file (its "magic bytes").
// Returns a key of UPLOAD_CONFIG.FILE_TYPES, or null.
export function detectFileType(buffer) {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  return null;
}

// Checks specific to PDF files
function inspectPdf(buffer) {
  // A complete PDF ends with %%EOF: its absence means a cut or corrupted file
  const tail = buffer
    .subarray(Math.max(0, buffer.length - UPLOAD_CONFIG.PDF.EOF_WINDOW_BYTES))
    .toString("latin1");
  if (!tail.includes("%%EOF")) {
    throw rejectUpload("This PDF file looks incomplete or corrupted.", 422, "pdf_incomplete");
  }

  // Scripts and launch actions have no place in a thesis. This is a heuristic:
  // the antivirus scan is the stronger protection.
  if (UPLOAD_CONFIG.PDF.ACTIVE_CONTENT.test(buffer.toString("latin1"))) {
    throw rejectUpload(
      "This PDF contains active content (scripts) and cannot be accepted.", 422, "pdf_active_content"
    );
  }
}

const INSPECTORS = { pdf: inspectPdf };

export function inspectContent(type, buffer) {
  INSPECTORS[type]?.(buffer);
}