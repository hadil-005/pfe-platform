// =====================================================
// backend/src/config/uploads.js
// Everything about file uploads, in one place.
// =====================================================

import { env } from "./env.js";

export const UPLOAD_CONFIG = Object.freeze({
  MAX_BYTES: env.MAX_UPLOAD_MB * 1024 * 1024, // set MAX_UPLOAD_MB in .env to change it
  FIELD_NAME: "file",                          // name of the form field carrying the file
  MAX_ORIGINAL_NAME_LENGTH: 255,

  // Accepted file types. To accept another type, add it here AND teach
  // detectFileType() (uploadValidation.service.js) its signature.
  FILE_TYPES: Object.freeze({
    pdf: { extension: "pdf", mime: "application/pdf", label: "PDF" },
  }),
  DEFAULT_ALLOWED_TYPES: ["pdf"],

  PDF: Object.freeze({
    EOF_WINDOW_BYTES: 4096, // a complete PDF ends with "%%EOF" in its last bytes
    // Active content names: /JavaScript, /JS, /Launch (heuristic, see the notes of Day 17)
    ACTIVE_CONTENT: /\/(JavaScript|JS|Launch)(?![A-Za-z0-9])/,
  }),

  SCAN: Object.freeze({
    TIMEOUT_MS: 30000,       // give up on the antivirus after 30 s (the upload is then refused)
    CHUNK_BYTES: 64 * 1024,
  }),
});