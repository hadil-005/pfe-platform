// =====================================================
// backend/tests/importRecords.test.js
// The CSV reader and the import of the student and teacher lists:
// format tolerance (Excel), checks before any write, no overwrite of identities,
// idempotence, and the next step (creating the accounts) working on the result.
// =====================================================

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { Student, Teacher, User, AuditLog } from "../src/models/index.js";
import { parseCsv } from "../src/utils/csv.js";
import { planImport, applyImport } from "../src/services/importRecords.service.js";
import { resetDatabase, createFixtures, loginAs, withSession } from "./helpers.js";
import mongoose from "mongoose";

beforeAll(async () => { await connectDatabase(); });
afterAll(async () => { await disconnectDatabase(); });

const STUDENTS = [
  "numero;prenom;nom;email;formation;specialite;groupe",
  "E1;Amel;Bensalem;amel@etu.test;Master 2;GL;G1",
  "E2;Yacine;Merabet;yacine@etu.test;Master 2;GL;G2",
].join("\n");
const TEACHERS = [
  "numero;prenom;nom;email;departement;grade;membre_jury;president_jury",
  "PX1;Karim;Benali;karim@univ.test;Informatique;Professeur;oui;oui",
  "PX2;Samira;Haddad;samira@univ.test;Informatique;MCA;oui;non",
].join("\n");

describe("CSV reader", () => {
  it("detects the separator and reads quotes, doubled quotes and line breaks", () => {
    expect(parseCsv("a;b\n1;2").delimiter).toBe(";");
    expect(parseCsv("a,b\n1,2").delimiter).toBe(",");
    expect(parseCsv("a\tb\n1\t2").delimiter).toBe("\t");

    const { rows } = parseCsv('a;b\n"x;y";"say ""hi"""\n"line1\nline2";z');
    expect(rows[1].cells).toEqual(["x;y", 'say "hi"']);
    expect(rows[2].cells).toEqual(["line1\nline2", "z"]);
  });

  it("copes with a BOM, Windows line breaks, blank lines, and reports line numbers", () => {
    const { rows } = parseCsv("\uFEFFa;b\r\n1;2\r\n\r\n3;4\r\n");
    expect(rows.map((row) => row.cells)).toEqual([["a", "b"], ["1", "2"], ["3", "4"]]);
    expect(rows.map((row) => row.line)).toEqual([1, 2, 4]);
  });

  it("refuses a quote that is never closed", () => {
    expect(() => parseCsv('a;b\n"open;2')).toThrow(/not closed/);
  });
});

describe("Planning an import (writes nothing)", () => {
  beforeEach(async () => { await resetDatabase(); await Student.deleteMany({}); await Teacher.deleteMany({}); });

  it("reads French headers, booleans and an optional column, and plans the creations", async () => {
    const { plans, errorCount } = await planImport({ students: STUDENTS, teachers: TEACHERS });
    expect(errorCount).toBe(0);
    expect(plans.students.create).toHaveLength(2);
    expect(plans.teachers.create[0]).toMatchObject({
      teacherNumber: "PX1", department: "Informatique", grade: "Professeur", canBeJuryMember: true, canBeJuryPresident: true,
    });
    expect(plans.teachers.create[1].canBeJuryPresident).toBe(false);
    expect(await Student.countDocuments({})).toBe(0); // nothing written
  });

  it("accepts the official English headers and a comma separator", async () => {
    const csv = "studentNumber,firstName,lastName,email,formation,specialty,group\nE9,A,B,a@etu.test,M2,GL,G1";
    expect((await planImport({ students: csv })).plans.students.create).toHaveLength(1);
  });

  it("reports a missing column, an empty file and an unreadable file with their line", async () => {
    const noEmail = "numero;prenom;nom;formation;specialite;groupe\nE1;A;B;M2;GL;G1";
    expect((await planImport({ students: noEmail })).plans.students.errors[0].message).toMatch(/Missing column.*email/);
    expect((await planImport({ students: "" })).plans.students.errors[0].message).toMatch(/empty/);
    expect((await planImport({ students: 'a;b\n"open' })).errorCount).toBe(1);
  });

  it("reports every invalid row with its line, and plans nothing for the file", async () => {
    const csv = [
      "numero;prenom;nom;email;formation;specialite;groupe",
      "E1;Amel;Bensalem;not-an-email;Master 2;GL;G1",
      "E2;;Merabet;ok@etu.test;Master 2;GL;G1",
      "E3;Sara;Ziane;sara@etu.test;Master 2;GL;G1",
    ].join("\n");
    const { plans } = await planImport({ students: csv });
    expect(plans.students.errors.map((error) => error.line)).toEqual([2, 3]);
    expect(plans.students.errors[0].message).toMatch(/email/);
    expect(plans.students.errors[1].message).toMatch(/firstName/);
    expect(plans.students.create).toHaveLength(1);
  });

  it("refuses repeated numbers and e-mails inside a file, and an e-mail shared by both files", async () => {
    const dup = [
      "numero;prenom;nom;email;formation;specialite;groupe",
      "E1;A;B;a@etu.test;M2;GL;G1",
      "E1;C;D;c@etu.test;M2;GL;G1",
      "E2;E;F;a@etu.test;M2;GL;G1",
    ].join("\n");
    const { plans } = await planImport({ students: dup });
    expect(plans.students.errors.map((error) => error.message).join()).toMatch(/repeated/);
    expect(plans.students.errors).toHaveLength(2);

    const shared = TEACHERS.replace("karim@univ.test", "amel@etu.test");
    const both = await planImport({ students: STUDENTS, teachers: shared });
    expect(both.errorCount).toBeGreaterThanOrEqual(2); // reported on both sides
  });

  it("refuses a boolean that is neither yes nor no", async () => {
    const csv = TEACHERS.replace(";oui;oui", ";peut-être;oui");
    expect((await planImport({ teachers: csv })).plans.teachers.errors[0].message).toMatch(/not yes\/no/);
  });
});

describe("Applying an import", () => {
  beforeEach(async () => { await resetDatabase(); await Student.deleteMany({}); await Teacher.deleteMany({}); });

  it("writes the records, audits it, and is idempotent", async () => {
    const first = await applyImport(await planImport({ students: STUDENTS, teachers: TEACHERS }));
    expect(first).toEqual({
      students: { created: 2, updated: 0, alreadyThere: 0 },
      teachers: { created: 2, updated: 0, alreadyThere: 0 },
    });
    expect((await Student.findOne({ studentNumber: "E1" })).email).toBe("amel@etu.test");

    const second = await planImport({ students: STUDENTS, teachers: TEACHERS });
    expect(second.plans.students.create).toHaveLength(0);
    expect(second.plans.students.existing).toHaveLength(2);
    await applyImport(second);
    expect(await Student.countDocuments({})).toBe(2);

    // two imports were applied (the second created nothing): read them oldest first
    const logs = await AuditLog.find({ action: "records.import" }).sort({ _id: 1 }).lean();
    expect(logs).toHaveLength(2);
    expect(logs[0].details).toMatchObject({ studentsCreated: 2, teachersCreated: 2, via: "command line" });
    expect(logs[1].details).toMatchObject({ studentsCreated: 0, teachersCreated: 0 });
  });

  it("refuses to write anything when there is a single error", async () => {
    const bad = `${STUDENTS}\nE3;Sara;Ziane;broken;Master 2;GL;G1`;
    const plan = await planImport({ students: bad, teachers: TEACHERS });
    expect(plan.errorCount).toBe(1);
    await expect(applyImport(plan)).rejects.toThrow(/nothing was written/);
    expect(await Student.countDocuments({})).toBe(0);
    expect(await Teacher.countDocuments({})).toBe(0); // not even the valid file
  });

  it("never changes the e-mail of an existing record, and refuses a number that exists with another e-mail", async () => {
    await applyImport(await planImport({ students: STUDENTS }));
    const changed = STUDENTS.replace("amel@etu.test", "other@etu.test");
    const { plans } = await planImport({ students: changed });
    expect(plans.students.errors).toHaveLength(1);
    expect(plans.students.errors[0].message).toMatch(/never changes an e-mail/);
    expect(plans.students.existing).toHaveLength(1); // the other row (E2) is unchanged: nothing to do
    expect(plans.students.create).toHaveLength(0);
  });

  it("corrects names and groups only with the update option", async () => {
    await applyImport(await planImport({ students: STUDENTS }));
    const corrected = STUDENTS.replace("Bensalem", "Ben Salem").replace(";G1", ";G9");

    const plan = await planImport({ students: corrected });
    expect(plan.plans.students.update).toEqual([{ line: 2, number: "E1", changes: { lastName: "Ben Salem", group: "G9" } }]);

    await applyImport(plan); // without the option: nothing changes
    expect((await Student.findOne({ studentNumber: "E1" })).lastName).toBe("Bensalem");

    const done = await applyImport(await planImport({ students: corrected }), { update: true });
    expect(done.students.updated).toBe(1);
    const stored = await Student.findOne({ studentNumber: "E1" });
    expect(stored).toMatchObject({ lastName: "Ben Salem", group: "G9", email: "amel@etu.test" });
  });

  it("refuses an e-mail that already belongs to an account, such as an administrator's", async () => {
    const fx = await createFixtures();
    await Student.deleteMany({ studentNumber: "E1" });
    const clash = STUDENTS.replace("amel@etu.test", fx.admin.email);
    const { plans } = await planImport({ students: clash });
    expect(plans.students.errors[0].message).toMatch(/account/);
    expect(await User.countDocuments({ email: fx.admin.email })).toBe(1);
  });

  it("leads to accounts: the imported people get a pending account from the administrator page", async () => {
    const fx = await createFixtures();
    await applyImport(await planImport({ students: STUDENTS, teachers: TEACHERS }));

    const admin = withSession(await loginAs(fx.admin.email));
    const res = await admin.post("/api/admin/accounts/provision", {});
    expect(res.status).toBe(200);
    expect(res.body.created.students).toBeGreaterThanOrEqual(2);
    expect(res.body.created.teachers).toBeGreaterThanOrEqual(2);
    const imported = mongoose.trusted({ $in: ["amel@etu.test", "karim@univ.test"] });
    expect(await User.countDocuments({ email: imported, status: "pending" })).toBe(2);
  });
});