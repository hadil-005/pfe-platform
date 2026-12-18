// =====================================================
// backend/src/seed/seedDemoDossiers.js
// DEVELOPMENT ONLY. Run AFTER "npm run seed":  npm run seed:demo
// Creates 4 assigned students with real (small) PDF documents, to try the
// dossier tracking, the defense scheduling and the downloads:
//   Imane  : 3 documents  -> ready to be scheduled
//   Rayan  : 3 documents  -> ready to be scheduled
//   Meriem : authorization only
//   Anis   : no document
// The storage folder is emptied first (the seed erased the database, so the
// old files would be orphans).
// =====================================================

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import { env } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { DOCUMENT_TYPE } from "../config/constants.js";
import { Application, Assignment, DocumentFile, Student, Subject, User } from "../models/index.js";
import { saveFile } from "../services/fileStorage.service.js";

// ---------- CONFIGURATION ----------
const { DEFENSE_AUTHORIZATION: AUTH, FINAL_THESIS: THESIS, PLAGIARISM_REPORT: PLAGIARISM } = DOCUMENT_TYPE;
// [student number, subject title, documents already deposited]
const DEMO = [
  ["E2026004", "Application mobile de suivi médical", [AUTH, THESIS, PLAGIARISM]],
  ["E2026005", "Supervision réseau avec tableau de bord temps réel", [AUTH, THESIS, PLAGIARISM]],
  ["E2026006", "Système de gestion de bibliothèque", [AUTH]],
  ["E2026007", "Détection d'intrusions réseau par apprentissage", []],
];
const FILE_NAMES = { [AUTH]: "autorisation.pdf", [THESIS]: "memoire.pdf", [PLAGIARISM]: "plagiat.pdf" };
const TITLES = { [AUTH]: "Autorisation de soutenance", [THESIS]: "Mémoire final", [PLAGIARISM]: "Rapport de plagiat" };
// -----------------------------------

if (env.isProduction) {
  console.error("[DEMO] Refusing to run in production.");
  process.exit(1);
}

// A small valid PDF containing a few lines of text
function makePdf(lines) {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.fontSize(18).text(lines.join("\n"));
    doc.end();
  });
}

await connectDatabase();

// Empty the storage folder, but only if it really is the upload folder
if (env.UPLOAD_DIR.endsWith(path.join("storage", "uploads"))) {
  await fs.rm(env.UPLOAD_DIR, { recursive: true, force: true });
}

for (const [studentNumber, subjectTitle, deposited] of DEMO) {
  const student = await Student.findOne({ studentNumber });
  const subject = await Subject.findOne({ title: subjectTitle });
  if (!student || !subject) {
    console.error(`[DEMO] Missing data for ${studentNumber}: run "npm run seed" first.`);
    process.exit(1);
  }
  const teacherUser = await User.findOne({ teacher: subject.teacher });
  const studentUser = await User.findOne({ student: student._id });

  const application = await Application.create({
    student: student._id, subject: subject._id, status: "accepted", slot: 1,
    decidedBy: teacherUser._id, decidedAt: new Date(),
  });
  const assignment = await Assignment.create({
    student: student._id, subject: subject._id, teacher: subject.teacher,
    application: application._id, assignedBy: teacherUser._id, seat: 1,
  });

  for (const type of deposited) {
    const buffer = await makePdf([TITLES[type], `${student.firstName} ${student.lastName}`, subject.title]);
    await DocumentFile.create({
      assignment: assignment._id, student: student._id, subject: subject._id, supervisor: subject.teacher,
      type, currentVersion: 1,
      versions: [{
        versionNumber: 1,
        storedFileName: await saveFile(buffer, "pdf"),
        originalFileName: FILE_NAMES[type],
        mimeType: "application/pdf",
        sizeBytes: buffer.length,
        sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
        uploadedBy: (type === AUTH ? teacherUser : studentUser)._id,
      }],
    });
  }
  console.log(`[DEMO] ${student.firstName} ${student.lastName}: ${deposited.length} document(s) | ${studentUser.email}`);
}

console.log("\n[DEMO] Done. Password of every account: the seed password (see npm run seed).");
await disconnectDatabase();