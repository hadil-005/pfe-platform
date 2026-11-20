// =====================================================
// backend/src/seed/checkConstraints.js
// DEVELOPMENT ONLY. Tries to break the database rules and
// checks that each attempt is refused.
// Run AFTER the seed with:  npm run db:check
// Each line must say PASS.
// =====================================================

import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import {
  Student, User, Subject, Application, Assignment, Defense, AuditLog,
} from "../models/index.js";
import { ROLES, SUBJECT_STATUS } from "../config/constants.js";

if (env.isProduction) {
  console.error("[CHECK] Refusing to run in production.");
  process.exit(1);
}

let passed = 0;
let failed = 0;

// Runs one test. The function must return true when the protection works.
async function test(label, fn) {
  try {
    const protectionWorks = await fn();
    console.log(`${protectionWorks ? "PASS" : "FAIL"}  ${label}`);
    protectionWorks ? passed++ : failed++;
  } catch (error) {
    console.log(`FAIL  ${label} -> unexpected error: ${error.message}`);
    failed++;
  }
}

const isDuplicateKeyError = (error) => error?.code === 11000;

async function run() {
  await connectDatabase();
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).init()));

  await test("A student account without a student record is rejected", async () => {
    try {
      await new User({ email: "x@univ.test", role: ROLES.STUDENT }).validate();
      return false;
    } catch (error) {
      return Boolean(error.errors?.student);
    }
  });

  await test("A jury of only 2 members is rejected", async () => {
    const id = () => new mongoose.Types.ObjectId();
    const defense = new Defense({
      assignment: id(), student: id(), subject: id(), supervisor: id(),
      date: new Date(), timeSlot: id(), room: id(), createdBy: id(),
      jury: [
        { teacher: id(), role: "president" },
        { teacher: id(), role: "member" },
      ],
    });
    try {
      await defense.validate();
      return false;
    } catch (error) {
      return Boolean(error.errors?.jury);
    }
  });

  await test("NoSQL injection {email: {$ne: null}} does not return a user", async () => {
    try {
      const user = await User.findOne({ email: { $ne: null } });
      return user === null;
    } catch (error) {
      return error.name === "CastError"; // refused outright: also fine
    }
  });

  await test("Audit logs cannot be modified or deleted", async () => {
    const log = await AuditLog.create({ action: "test.constraint-check", outcome: "success" });
    let updateBlocked = false;
    let saveBlocked = false;
    let deleteBlocked = false;
    try { await AuditLog.updateOne({ _id: log._id }, { action: "hacked" }); } catch { updateBlocked = true; }
    try { log.action = "hacked"; await log.save(); } catch { saveBlocked = true; }
    try { await AuditLog.deleteMany({ _id: log._id }); } catch { deleteBlocked = true; }
    return updateBlocked && saveBlocked && deleteBlocked;
  });

  // Tests that need real data (created, then cleaned up)
  const student = await Student.findOne();
  const subjects = await Subject.find({ status: SUBJECT_STATUS.VALIDATED }).limit(2);
  const admin = await User.findOne({ role: ROLES.ADMIN });
  const createdApplications = [];
  const createdAssignments = [];

  try {
    const application1 = await Application.create({ student: student._id, subject: subjects[0]._id });
    createdApplications.push(application1._id);

    await test("A student cannot apply twice to the same subject", async () => {
      try {
        const duplicate = await Application.create({ student: student._id, subject: subjects[0]._id });
        createdApplications.push(duplicate._id);
        return false;
      } catch (error) {
        return isDuplicateKeyError(error);
      }
    });

    const application2 = await Application.create({ student: student._id, subject: subjects[1]._id });
    createdApplications.push(application2._id);

    const assignment1 = await Assignment.create({
      student: student._id, subject: subjects[0]._id, teacher: subjects[0].teacher,
      application: application1._id, assignedBy: admin._id,
    });
    createdAssignments.push(assignment1._id);

    await test("A student cannot have two active assignments", async () => {
      try {
        const second = await Assignment.create({
          student: student._id, subject: subjects[1]._id, teacher: subjects[1].teacher,
          application: application2._id, assignedBy: admin._id,
        });
        createdAssignments.push(second._id);
        return false;
      } catch (error) {
        return isDuplicateKeyError(error);
      }
    });
  } finally {
    // Clean up the temporary test data
    await Assignment.deleteMany({ _id: mongoose.trusted({ $in: createdAssignments }) });
    await Application.deleteMany({ _id: mongoose.trusted({ $in: createdApplications }) });
  }

  console.log(`\n[CHECK] ${passed} passed, ${failed} failed.`);
  await disconnectDatabase();
  process.exit(failed === 0 ? 0 : 1);
}

run().catch(async (error) => {
  console.error("[CHECK] Failed:", error);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});