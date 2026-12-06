// =====================================================
// backend/src/middleware/upload.js
// Receives ONE file from a multipart form and keeps it in memory.
// The limits are enforced WHILE the file is received.
//
// ORDER IN A ROUTE (important):
//   protect("permission")  ->  uploadLimiter  ->  receiveFile()  ->  handler
// Authentication comes first, so that an anonymous visitor can never make
// the server read a 25 MB body.
// =====================================================

import multer from "multer";
import { UPLOAD_CONFIG } from "../config/uploads.js";
import { AppError } from "../utils/AppError.js";

// ---------- CONFIGURATION ----------
const LIMITS = {
  fileSize: UPLOAD_CONFIG.MAX_BYTES,
  files: 1,        // one file per request
  fields: 5,       // text fields next to the file
  fieldSize: 2048, // size of each text field
  parts: 8,
  headerPairs: 20,
};
// -----------------------------------

const uploader = multer({ storage: multer.memoryStorage(), limits: LIMITS });

const MULTER_ERRORS = {
  LIMIT_FILE_SIZE: [413, "File too large."],
  LIMIT_FILE_COUNT: [400, "Only one file is accepted."],
  LIMIT_UNEXPECTED_FILE: [400, "Unexpected file field."],
  LIMIT_FIELD_COUNT: [400, "Too many fields."],
  LIMIT_FIELD_VALUE: [400, "A field is too long."],
  LIMIT_PART_COUNT: [400, "Too many parts."],
};

export function receiveFile(fieldName = UPLOAD_CONFIG.FIELD_NAME) {
  const handler = uploader.single(fieldName);

  return (req, res, next) => {
    handler(req, res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        const [status, message] = MULTER_ERRORS[error.code] ?? [400, "Invalid upload."];
        return next(new AppError(message, status));
      }
      // Broken form data (cut connection, bad format...)
      return next(new AppError("Malformed upload.", 400));
    });
  };
}