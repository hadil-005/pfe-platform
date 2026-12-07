// =====================================================
// backend/src/config/documents.js
// The rules of the document workflow, in one place.
// =====================================================

import { DOCUMENT_TYPE } from "./constants.js";

const { DEFENSE_AUTHORIZATION, FINAL_THESIS, PLAGIARISM_REPORT, DEFENSE_REPORT } = DOCUMENT_TYPE;

// uploader : who may deposit it ("teacher" = the supervisor, "student" = the owner)
// readers  : who may read it
//            admin | supervisor (teacher of the assignment) | student (the owner)
//            | jury (teachers of the scheduled defense)
// slug     : ASCII word used in the name of downloaded files
export const DOCUMENT_INFO = Object.freeze({
  [DEFENSE_AUTHORIZATION]: {
    slug: "autorisation-soutenance",
    uploader: "teacher",
    readers: ["admin", "supervisor", "student", "jury"],
  },
  [FINAL_THESIS]: {
    slug: "memoire-final",
    uploader: "student",
    readers: ["admin", "supervisor", "student", "jury"],
  },
  [PLAGIARISM_REPORT]: {
    slug: "rapport-plagiat",
    uploader: "student",
    readers: ["admin", "supervisor", "student", "jury"],
  },
  [DEFENSE_REPORT]: {
    slug: "rapport-soutenance",
    uploader: "jury_president_or_admin", // built on Day 24
    readers: ["admin", "supervisor", "jury"],
  },
});

// The three documents required before a defense can be scheduled, in process order
export const REQUIRED_DOCUMENT_TYPES = Object.freeze([
  DEFENSE_AUTHORIZATION, FINAL_THESIS, PLAGIARISM_REPORT,
]);

// ---------- RULES ----------
export const DOCUMENT_RULES = Object.freeze({
  MAX_VERSIONS: 10,                                     // versions kept per document
  ALLOW_REPLACEMENT: true,                              // false: a document can only be deposited once
  REQUIRE_AUTHORIZATION_BEFORE_STUDENT_UPLOADS: true,   // the student deposits AFTER the authorization
  LOCK_WHEN_DEFENSE_SCHEDULED: true,                    // no replacement once a defense is scheduled
  VERIFY_INTEGRITY_ON_DOWNLOAD: true,                   // compare the file with its SHA-256 before sending
});