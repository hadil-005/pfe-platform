// =====================================================
// backend/src/services/importRecords.service.js
// Loads the INSTITUTIONAL lists (students, teachers) from CSV files.
// Two steps, so that nothing is written by surprise:
//   planImport()  reads and checks EVERYTHING, writes nothing
//   applyImport() writes, and only if the plan has no error at all
// Rules: numbers and e-mails are unique; an import never changes an e-mail address
// (it is the login) nor a number; running it twice changes nothing (idempotent).
// =====================================================

import mongoose from "mongoose";
import { Student, Teacher, User } from "../models/index.js";
import { logAudit } from "../utils/audit.js";
import { parseCsv } from "../utils/csv.js";

// ---------- CONFIGURATION ----------
const MAX_ROWS = 20000;
const BATCH_SIZE = 500;
const TRUE_WORDS = ["true", "1", "oui", "yes", "vrai", "x"];
const FALSE_WORDS = ["false", "0", "non", "no", "faux"];

// Accepted column names (accents, capitals, spaces and "_" are ignored): the first one is the official name
const SHARED = {
  firstName: ["firstname", "prenom"],
  lastName: ["lastname", "nom"],
  email: ["email", "courriel", "adressemail", "adresseemail"],
};
const KINDS = {
  students: {
    Model: Student,
    Other: Teacher,
    label: "student",
    otherLabel: "teacher",
    numberField: "studentNumber",
    fields: {
      studentNumber: ["studentnumber", "numero", "numeroetudiant", "matricule"],
      ...SHARED,
      formation: ["formation"],
      specialty: ["specialty", "specialite"],
      group: ["group", "groupe"],
    },
    required: ["studentNumber", "firstName", "lastName", "email", "formation", "specialty", "group"],
    updatable: ["firstName", "lastName", "formation", "specialty", "group"],
    booleans: [],
  },
  teachers: {
    Model: Teacher,
    Other: Student,
    label: "teacher",
    otherLabel: "student",
    numberField: "teacherNumber",
    fields: {
      teacherNumber: ["teachernumber", "numero", "numeroenseignant", "matricule"],
      ...SHARED,
      department: ["department", "departement"],
      grade: ["grade"],
      canBeJuryMember: ["canbejurymember", "membrejury"],
      canBeJuryPresident: ["canbejurypresident", "presidentjury"],
    },
    required: ["teacherNumber", "firstName", "lastName", "email", "department"],
    updatable: ["firstName", "lastName", "department", "grade"],
    booleans: ["canBeJuryMember", "canBeJuryPresident"],
  },
};
// -----------------------------------

const normalizeHeader = (text) =>
  String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

function parseBoolean(raw) {
  const word = raw.trim().toLowerCase();
  if (TRUE_WORDS.includes(word)) return true;
  if (FALSE_WORDS.includes(word)) return false;
  return null;
}

// Step 1: text -> rows of values (+ problems of format)
function readFile(kind, text) {
  const config = KINDS[kind];
  let parsed;
  try {
    parsed = parseCsv(text);
  } catch (error) {
    return { rows: [], problems: [{ line: 0, message: error.message }] };
  }
  const [header, ...body] = parsed.rows;
  if (!header) return { rows: [], problems: [{ line: 0, message: "The file is empty." }] };

  const columnOf = {};
  header.cells.forEach((cell, index) => {
    const key = normalizeHeader(cell);
    for (const [field, aliases] of Object.entries(config.fields)) {
      if (aliases.includes(key) && columnOf[field] === undefined) columnOf[field] = index;
    }
  });
  const missing = config.required.filter((field) => columnOf[field] === undefined);
  if (missing.length > 0) {
    return { rows: [], problems: [{ line: header.line, message: `Missing column(s): ${missing.join(", ")}.` }] };
  }
  if (body.length > MAX_ROWS) {
    return { rows: [], problems: [{ line: 0, message: `More than ${MAX_ROWS} rows.` }] };
  }

  const problems = [];
  const rows = body.map((row) => {
    const values = {};
    for (const [field, index] of Object.entries(columnOf)) {
      const raw = (row.cells[index] ?? "").trim();
      if (raw === "") continue; // an empty cell is "not given"
      if (config.booleans.includes(field)) {
        const value = parseBoolean(raw);
        if (value === null) problems.push({ line: row.line, message: `${field}: "${raw}" is not yes/no.` });
        else values[field] = value;
      } else {
        values[field] = field === "email" ? raw.toLowerCase() : raw;
      }
    }
    return { line: row.line, values };
  });
  return { rows, problems };
}

// The rules of the model itself (required, length, e-mail format)
// The rules of the model itself (required, length, e-mail format)
async function modelProblems(Model, values) {
  try {
    await new Model(values).validate();
    return [];
  } catch (error) {
    return error.errors ? Object.keys(error.errors) : ["invalid"];
  }
}

// Step 2: rows -> what to create, what exists, what to update, what is wrong
async function planKind(kind, file, otherFileEmails) {
  const config = KINDS[kind];
  const plan = {
    kind, total: file.rows.length, create: [], existing: [], update: [],
    errors: file.problems.map((problem) => ({ ...problem })),
  };
  const fail = (line, message) => plan.errors.push({ line, message });

  // 2a. each row is valid, and nothing is repeated inside the file
  const numberLines = new Map();
  const emailLines = new Map();
  const valid = [];
  for (const row of file.rows) {
    const invalid = await modelProblems(config.Model, row.values);
    if (invalid.length > 0) { fail(row.line, `Invalid or missing: ${invalid.join(", ")}.`); continue; }
    const number = row.values[config.numberField];
    const { email } = row.values;
    if (numberLines.has(number)) { fail(row.line, `${config.numberField} "${number}" is repeated (first at line ${numberLines.get(number)}).`); continue; }
    if (emailLines.has(email)) { fail(row.line, `E-mail "${email}" is repeated (first at line ${emailLines.get(email)}).`); continue; }
    if (otherFileEmails.has(email)) { fail(row.line, `E-mail "${email}" also appears in the ${config.otherLabel} file.`); continue; }
    numberLines.set(number, row.line);
    emailLines.set(email, row.line);
    valid.push(row);
  }
  if (valid.length === 0) return plan;

  // 2b. what is already in the database
  const numbers = valid.map((row) => row.values[config.numberField]);
  const emails = valid.map((row) => row.values.email);
  const [byNumber, byEmail, others, users] = await Promise.all([
    config.Model.find({ [config.numberField]: mongoose.trusted({ $in: numbers }) }).lean(),
    config.Model.find({ email: mongoose.trusted({ $in: emails }) }).lean(),
    config.Other.find({ email: mongoose.trusted({ $in: emails }) }).select("email").lean(),
    User.find({ email: mongoose.trusted({ $in: emails }) }).select("email").lean(),
  ]);
  const numberMap = new Map(byNumber.map((record) => [record[config.numberField], record]));
  const emailMap = new Map(byEmail.map((record) => [record.email, record]));
  const otherEmails = new Set(others.map((record) => record.email));
  const accountEmails = new Set(users.map((user) => user.email));

  // 2c. classify
  for (const row of valid) {
    const { values } = row;
    const number = values[config.numberField];
    const sameNumber = numberMap.get(number);
    const sameEmail = emailMap.get(values.email);

    if (otherEmails.has(values.email)) { fail(row.line, `E-mail "${values.email}" already belongs to a ${config.otherLabel}.`); continue; }
    if (sameNumber) {
      if (sameNumber.email !== values.email) {
        fail(row.line, `${number} already exists with another e-mail address (an import never changes an e-mail).`);
        continue;
      }
      plan.existing.push({ line: row.line, number });
      const changes = Object.fromEntries(
        config.updatable.filter((field) => values[field] !== undefined && values[field] !== sameNumber[field])
          .map((field) => [field, values[field]])
      );
      if (Object.keys(changes).length > 0) plan.update.push({ line: row.line, number, changes });
      continue;
    }
    if (sameEmail) { fail(row.line, `E-mail "${values.email}" already belongs to ${sameEmail[config.numberField]}.`); continue; }
    if (accountEmails.has(values.email)) { fail(row.line, `E-mail "${values.email}" is already used by an account.`); continue; }
    plan.create.push(values);
  }
  return plan;
}

// input: { students: "csv text", teachers: "csv text" } (either one can be missing)
export async function planImport(input) {
  const files = {};
  for (const kind of Object.keys(KINDS)) {
    if (typeof input[kind] === "string") files[kind] = readFile(kind, input[kind]);
  }
  const emailsOf = (kind) => new Set((files[kind]?.rows ?? []).map((row) => row.values.email).filter(Boolean));

  const plans = {};
  for (const kind of Object.keys(files)) {
    plans[kind] = await planKind(kind, files[kind], emailsOf(kind === "students" ? "teachers" : "students"));
  }
  const errorCount = Object.values(plans).reduce((sum, plan) => sum + plan.errors.length, 0);
  return { plans, errorCount };
}

// Writes the plan. Refuses if there is ANY error. With update: also corrects names, formation...
export async function applyImport(result, { update = false } = {}) {
  if (result.errorCount > 0) throw new Error("The import has errors: nothing was written.");

  const done = {};
  for (const [kind, plan] of Object.entries(result.plans)) {
    const config = KINDS[kind];
    let created = 0;
    for (let start = 0; start < plan.create.length; start += BATCH_SIZE) {
      const inserted = await config.Model.insertMany(plan.create.slice(start, start + BATCH_SIZE), { ordered: false });
      created += inserted.length;
    }
    let updated = 0;
    if (update && plan.update.length > 0) {
      const outcome = await config.Model.bulkWrite(
        plan.update.map(({ number, changes }) => ({
          updateOne: { filter: { [config.numberField]: number }, update: { $set: changes } },
        }))
      );
      updated = outcome.modifiedCount;
    }
    done[kind] = { created, updated, alreadyThere: plan.existing.length };
  }

  await logAudit({
    action: "records.import", outcome: "success", resourceType: "records",
    details: {
      studentsCreated: done.students?.created ?? 0, studentsUpdated: done.students?.updated ?? 0,
      teachersCreated: done.teachers?.created ?? 0, teachersUpdated: done.teachers?.updated ?? 0,
      via: "command line",
    },
  });
  return done;
}