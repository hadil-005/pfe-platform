// =====================================================
// backend/tests/security/concurrency.test.js
// RULE: the same operation sent twice at the same moment (a double click,
// two tabs, two administrators, an attacker with a script) never breaks
// an invariant. Each test fires the requests TOGETHER, then checks the
// state of the database, not only the answers.
// Security file, section 5.
// =====================================================

import { describe, it, expect, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/utils/mailer.js", () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
}));

import { sendMail } from "../../src/utils/mailer.js";
import app from "../../src/app.js";
import {
  Student, Application, Assignment, DocumentFile, User, Defense, TeacherBooking,
} from "../../src/models/index.js";
import { ROLES, USER_STATUS } from "../../src/config/constants.js";
import {
  useWorld, makeSubject, makeApplication, makeAssignment, makeStudentWithSession,
  teacherUpload, studentUpload, completeDossier, makePdf, storedFiles, makeDefenseResources, scheduleBody, storedFiles as files,
} from "./world.js";
import { ORIGIN } from "../helpers.js";

const w = useWorld();
const statusesOf = (results) => results.map((res) => res.status).sort();
const tokenFromLastMail = () => sendMail.mock.calls.at(-1)[0].text.match(/token=([A-Za-z0-9_-]+)/)[1];
const post = (url, body) => request(app).post(url).set("Origin", ORIGIN).send(body);

describe("S5 / assignments", () => {
  it("a subject with one place cannot be given to two students at once", async () => {
    const subject = await makeSubject({ teacherId: w.fx.teacher._id, maxStudents: 1 });
    const first = await makeApplication({ studentId: w.fx.student._id, subjectId: subject._id });
    const second = await makeApplication({ studentId: w.fx.studentWithoutAccount._id, subjectId: subject._id });

    const results = await Promise.all([
      w.sessions.teacherA.post(`/api/teacher/applications/${first._id}/accept`, {}),
      w.sessions.teacherA.post(`/api/teacher/applications/${second._id}/accept`, {}),
    ]);
    expect(statusesOf(results)).toEqual([200, 409]);
    expect(await Assignment.countDocuments({ subject: subject._id })).toBe(1);
  });

  it("a student cannot be assigned twice, even by two teachers acting at the same moment", async () => {
    const subjectA = await makeSubject({ teacherId: w.fx.teacher._id });
    const subjectB = await makeSubject({ teacherId: w.fx.teacherWithoutAccount._id });
    const appA = await makeApplication({ studentId: w.fx.student._id, subjectId: subjectA._id });
    const appB = await makeApplication({ studentId: w.fx.student._id, subjectId: subjectB._id });

    const results = await Promise.all([
      w.sessions.teacherA.post(`/api/teacher/applications/${appA._id}/accept`, {}),
      w.sessions.teacherB.post(`/api/teacher/applications/${appB._id}/accept`, {}),
    ]);
    expect(statusesOf(results)).toEqual([200, 409]);
    expect(await Assignment.countDocuments({ student: w.fx.student._id })).toBe(1);
  });

  it("accepting and withdrawing at the same moment never leaves an inconsistent state", async () => {
    for (let round = 1; round <= 3; round++) {
      const extra = await makeStudentWithSession();
      const subject = await makeSubject({ teacherId: w.fx.teacher._id });
      const application = await makeApplication({ studentId: extra.record._id, subjectId: subject._id });

      const [withdraw, accept] = await Promise.all([
        extra.session.post(`/api/student/applications/${application._id}/withdraw`),
        w.sessions.teacherA.post(`/api/teacher/applications/${application._id}/accept`, {}),
      ]);
      // exactly one of the two actions won
      expect([withdraw.status, accept.status].filter((status) => status === 200), `round ${round}`).toHaveLength(1);

      // an assignment exists if, and only if, the application is accepted
      const stored = await Application.findById(application._id);
      const assignment = await Assignment.findOne({ application: application._id });
      if (stored.status === "accepted") {
        expect(assignment, `round ${round}`).not.toBeNull();
      } else {
        expect(stored.status, `round ${round}`).toBe("withdrawn");
        expect(assignment, `round ${round}`).toBeNull();
      }
    }
  });
});

describe("S1 / single-use links", () => {
  async function pendingAccount() {
    const record = await Student.create({
      studentNumber: "PEND1", firstName: "Pending", lastName: "Student", email: "pending.student@test.local",
      formation: "Master 2", specialty: "GL", group: "G1",
    });
    await User.create({ email: record.email, role: ROLES.STUDENT, student: record._id, status: USER_STATUS.PENDING });
    return record;
  }

  it("an activation link works once, even if used twice at the same moment", async () => {
    const record = await pendingAccount();
    sendMail.mockClear();
    await post("/api/auth/request-activation", { email: record.email });
    const token = tokenFromLastMail();

    const results = await Promise.all([
      post("/api/auth/activate", { token, password: "Strong-Passphrase-4821" }),
      post("/api/auth/activate", { token, password: "Another-Passphrase-9034" }),
    ]);
    expect(statusesOf(results)).toEqual([200, 400]);
    expect((await User.findOne({ email: record.email })).status).toBe("active");
  });

  it("a password reset link works once, even if used twice at the same moment", async () => {
    sendMail.mockClear();
    await post("/api/auth/forgot-password", { email: w.fx.student.email });
    const token = tokenFromLastMail();

    const results = await Promise.all([
      post("/api/auth/reset-password", { token, password: "Strong-Passphrase-4821" }),
      post("/api/auth/reset-password", { token, password: "Another-Passphrase-9034" }),
    ]);
    expect(statusesOf(results)).toEqual([200, 400]);
  });
});

describe("S4 / uploads", () => {
  it("two deposits of the same document at the same moment leave no orphan file", async () => {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });
    expect((await teacherUpload(w.sessions.teacherA, assignment)).status).toBe(201);

    const results = await Promise.all([
      studentUpload(w.sessions.studentA, "final_thesis", makePdf("one")),
      studentUpload(w.sessions.studentA, "final_thesis", makePdf("two")),
    ]);
    for (const res of results) expect([201, 409], `status ${res.status}`).toContain(res.status);
    expect(results.some((res) => res.status === 201)).toBe(true);

    // ONE document, and every file on the disk belongs to a version (+ the authorization)
    expect(await DocumentFile.countDocuments({ type: "final_thesis" })).toBe(1);
    const thesis = await DocumentFile.findOne({ type: "final_thesis" });
    expect(await files()).toHaveLength(thesis.versions.length + 1);
  });
});

describe("S5 / defenses", () => {
  it("the same student cannot be scheduled twice at the same moment, and nothing is left behind", async () => {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });
    await completeDossier(w, assignment);
    const resources = await makeDefenseResources();

    const results = await Promise.all([
      w.sessions.admin.post("/api/admin/defenses", scheduleBody(assignment, resources)),
      w.sessions.admin.post("/api/admin/defenses", scheduleBody(assignment, resources, { roomId: String(resources.room2._id) })),
    ]);
    expect(statusesOf(results)).toEqual([201, 409]);

    const survivors = await Defense.find({ active: true });
    expect(survivors).toHaveLength(1);
    const bookings = await TeacherBooking.find({});
    expect(bookings).toHaveLength(4); // the supervisor and the three jury members, once each
    expect(bookings.every((booking) => String(booking.defense) === String(survivors[0]._id))).toBe(true);
  });
});