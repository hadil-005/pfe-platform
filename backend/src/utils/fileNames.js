// =====================================================
// backend/src/utils/fileNames.js
// The name a user gives to a file is NEVER used to store it.
// It is only kept, cleaned, to be displayed.
// =====================================================

import { UPLOAD_CONFIG } from "../config/uploads.js";
import { normalizeText } from "./text.js";

// The name as typed by the user, made safe to DISPLAY (never to build a path)
export function sanitizeOriginalName(name) {
  let value = String(name ?? "");

  // multer reads names as latin1: restore UTF-8 accents when the text allows it
  if (/^[\u0000-\u00ff]*$/.test(value)) {
    const decoded = Buffer.from(value, "latin1").toString("utf8");
    if (!decoded.includes("\uFFFD")) value = decoded;
  }

  value = value.split(/[\\/]/).pop();                              // only the last part: no path
  value = value.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim(); // control and reserved characters
  value = value.replace(/^\.+/, "");                               // no leading dots ("..", hidden files)
  value = value.slice(0, UPLOAD_CONFIG.MAX_ORIGINAL_NAME_LENGTH);
  return value || "document";
}

// The name proposed to the browser when downloading: built from data WE control
// (document type, student number...), ASCII only.
//   buildDownloadName(["Mémoire final", "E2026-001"], "pdf") -> "memoire-final-e2026-001.pdf"
export function buildDownloadName(parts, extension) {
  const slug = normalizeText(parts.join(" "))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${slug || "document"}.${extension}`;
}