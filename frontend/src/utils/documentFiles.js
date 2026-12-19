
// =====================================================
// frontend/src/utils/documentFiles.js
// Name of the file saved on the user's computer. Built from data we
// control (type, version, student number): ASCII only, no user text.
//   buildFileName("final_thesis", 2, "E2026-001") -> "memoire-final-e2026-001-v2.pdf"
// =====================================================

import { DOCUMENT_TYPES } from "../config/documents.js";

// Documents that are not part of the 3 mandatory ones
const EXTRA_SLUGS = { defense_report: "rapport-soutenance" };

export function buildFileName(type, versionNumber, studentNumber) {
  const slug = DOCUMENT_TYPES[type]?.fileSlug ?? EXTRA_SLUGS[type] ?? "document";
  const number = String(studentNumber ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${[slug, number, `v${versionNumber}`].filter(Boolean).join("-")}.pdf`;
}