// =====================================================
// backend/tests/helpers.js
// Shared tools for tests: clean database, fixtures, login.
// =====================================================

import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { hashPassword } from "../src/utils/password.js";
import { ROLES, USER_STATUS } from "../src/config/constants.js";
import { Student, Teacher, User } from "../src/models/index.js";

export const TEST_PASSWORD = "Correct-Horse-Battery-9";
export const ORIGIN = env.CLIENT_ORIGINS[0]; // a website allowed by CORS

let cachedHash; // hashing is slow on purpose: do it only once

// Wipes the database. SAFETY: refuses to run on anything not ending with "_test".
export async function resetDatabase() {
  const name = mongoose.connection.name;
  if (!name.endsWith("_test")) {
    throw new Error(`Refusing to wipe database "${name}": it is not a test database.`);
  }
  const modelNames = mongoose.modelNames();
  await Promise.all(modelNames.map((m) => mongoose.model(m).init()));
  await mongoose.connection.dropDatabase();
  for (const modelName of modelNames) {
    const model = mongoose.model(modelName);
    await model.createCollection();
    await model.syncIndexes();
  }
}

// Creates: 1 admin, 2 teachers (1 with account), 2 students (1 with account)
export async function createFixtures() {
  const passwordHash = (cachedHash ??= await hashPassword(TEST_PASSWORD));

  const studentData = (n) => ({
    studentNumber: `T${n}`, firstName: `Student${n}`, lastName: "Test",
    email: `student${n}@test.local`, formation: "Master 2", specialty: "GL", group: "G1",
  });
  const teacherData = (n) => ({
    teacherNumber: `P${n}`, firstName: `Teacher${n}`, lastName: "Test",
    email: `teacher${n}@test.local`, department: "Informatique",
  });

  const [student, studentWithoutAccount] = await Student.create([studentData(1), studentData(2)]);
  const [teacher, teacherWithoutAccount] = await Teacher.create([teacherData(1), teacherData(2)]);

  const admin = await User.create({
    email: "admin@test.local", passwordHash, role: ROLES.ADMIN, status: USER_STATUS.ACTIVE,
  });
  const teacherUser = await User.create({
    email: teacher.email, passwordHash, role: ROLES.TEACHER, status: USER_STATUS.ACTIVE, teacher: teacher._id,
  });
  const studentUser = await User.create({
    email: student.email, passwordHash, role: ROLES.STUDENT, status: USER_STATUS.ACTIVE, student: student._id,
  });

  return { admin, teacher, teacherUser, student, studentUser, studentWithoutAccount, teacherWithoutAccount };
}

// Logs in and returns an "agent" that keeps the session cookie, plus the CSRF token
export async function loginAs(email, password = TEST_PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").set("Origin", ORIGIN).send({ email, password });
  if (res.status !== 200) throw new Error(`Test login failed for ${email}: HTTP ${res.status}`);
  return { agent, csrf: res.body.csrfToken };
}
// Creates a login account for a teacher record that has none
export async function createTeacherAccount(teacher) {
  const passwordHash = (cachedHash ??= await hashPassword(TEST_PASSWORD));
  return User.create({
    email: teacher.email, passwordHash, role: ROLES.TEACHER,
    status: USER_STATUS.ACTIVE, teacher: teacher._id,
  });
}

// Wraps a logged-in agent: adds the Origin and CSRF headers automatically
//   const session = withSession(await loginAs(email));
//   await session.post("/api/...", { ...body });
export function withSession({ agent, csrf }) {
  const safe = (req) => req.set("Origin", ORIGIN);
  const unsafe = (req, body) => {
    req.set("Origin", ORIGIN).set("X-CSRF-Token", csrf);
    return body === undefined ? req : req.send(body);
  };
  return {
    get: (url) => safe(agent.get(url)),
    post: (url, body) => unsafe(agent.post(url), body),
    patch: (url, body) => unsafe(agent.patch(url), body),
    delete: (url, body) => unsafe(agent.delete(url), body),
  };
}

// Creates a login account for a student record that has none
export async function createStudentAccount(student) {
  const passwordHash = (cachedHash ??= await hashPassword(TEST_PASSWORD));
  return User.create({
    email: student.email, passwordHash, role: ROLES.STUDENT,
    status: USER_STATUS.ACTIVE, student: student._id,
  });
}