// =====================================================
// backend/src/scripts/importRecords.js
// npm run import:records -- --students etudiants.csv --teachers enseignants.csv
//   (without --apply it only CHECKS and reports: a dry run)
// Options: --apply   write to the database (only if there is no error at all)
//          --update  also correct names, formation, department... of records that exist
// The files must be UTF-8 (Excel: "Save as" > "CSV UTF-8"). They contain personal
// data: keep them out of Git (the "imports" folder is ignored) and delete them afterwards.
// =====================================================

import fs from "node:fs/promises";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { applyImport, planImport } from "../services/importRecords.service.js";

// ---------- CONFIGURATION ----------
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_REPORTED_ERRORS = 50;
// -----------------------------------

const option = (name) => {
  const index = process.argv.indexOf(name);
  return index > -1 ? process.argv[index + 1] : undefined;
};
const has = (name) => process.argv.includes(name);

async function readUtf8(file) {
  const { size } = await fs.stat(file);
  if (size > MAX_FILE_BYTES) throw new Error(`${file} is larger than 5 MB.`);
  const text = await fs.readFile(file, "utf8");
  if (text.includes("\uFFFD")) throw new Error(`${file} is not UTF-8. In Excel: Save as > "CSV UTF-8 (comma delimited)".`);
  return text;
}

const studentsFile = option("--students");
const teachersFile = option("--teachers");
if (!studentsFile && !teachersFile) {
  console.error("Usage: npm run import:records -- --students etudiants.csv --teachers enseignants.csv [--apply] [--update]");
  process.exit(1);
}

await connectDatabase();
try {
  const input = {};
  if (studentsFile) input.students = await readUtf8(studentsFile);
  if (teachersFile) input.teachers = await readUtf8(teachersFile);

  const result = await planImport(input);
  for (const plan of Object.values(result.plans)) {
    console.log(`\n== ${plan.kind}: ${plan.total} row(s)`);
    console.log(`   to create: ${plan.create.length} | already there: ${plan.existing.length} | to correct: ${plan.update.length} | errors: ${plan.errors.length}`);
    for (const problem of plan.errors.slice(0, MAX_REPORTED_ERRORS)) {
      console.log(`   line ${problem.line}: ${problem.message}`);
    }
    if (plan.errors.length > MAX_REPORTED_ERRORS) console.log(`   ... and ${plan.errors.length - MAX_REPORTED_ERRORS} more`);
  }

  if (result.errorCount > 0) {
    console.log("\n[IMPORT] Errors found: NOTHING was written. Fix the file and run it again.");
    process.exitCode = 1;
  } else if (!has("--apply")) {
    console.log("\n[IMPORT] Dry run: no error, nothing written. Add --apply to write.");
  } else {
    const done = await applyImport(result, { update: has("--update") });
    console.log(`\n[IMPORT] Written: ${JSON.stringify(done)}`);
    console.log("[IMPORT] Next: Administration > Comptes > Créer les comptes manquants.");
  }
} catch (error) {
  console.error(`[IMPORT] ${error.message}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}