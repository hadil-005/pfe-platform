// =====================================================
// backend/tests/security/businessRules.test.js
// RULE: the process cannot be skipped or forced, whatever the client
// sends. Each test is an attempt to break one rule of the specification,
// through the real routes. Security file, section 5 (and 1 for sessions).
// =====================================================

import { describe, it, expect } from "vitest";
import {
  Subject, Application, Assignment, DocumentFile, Defense, Session, Teacher,
} from "../../src/models/index.js";
import { RULES } from "../../src/config/constants.js";
import {
  useWorld, VALID_SUBJECT, GHOST_ID, makeSubject, makeApplication, makeAssignment,
  completeDossier, teacherUpload, studentUpload, attach, makePdf, makeDefenseResources, scheduleBody, iso,
} from "./world.js";

const w = useWorld();
const APPLICATIONS = "/api/student/applications";

describe("S5 / applications", () => {
  it("a student cannot hold more applications than the limit", async () => {
    const subjects = [];
    for (let i = 0; i <= RULES.MAX_APPLICATIONS_PER_STUDENT; i++) {
      subjects.push(await makeSubject({ teacherId: w.fx.teacher._id }));
    }
    const statuses = [];
    for (const subject of subjects) {
      statuses.push((await w.sessions.studentA.post(APPLICATIONS, { subjectId: String(subject._id) })).status);
    }
    expect(statuses.filter((s) => s === 201)).toHaveLength(RULES.MAX_APPLICATIONS_PER_STUDENT);
    expect(statuses.at(-1)).toBe(409);
    expect(await Application.countDocuments({ student: w.fx.student._id })).toBe(RULES.MAX_APPLICATIONS_PER_STUDENT);
  });

  it("a student cannot apply to a subject that is hidden, closed or from another year", async () => {
    for (const overrides of [
      { status: "draft" }, { status: "submitted" }, { status: "refused" }, { status: "closed" },
      { academicYear: "2025-2026" },
    ]) {
      const subject = await makeSubject({ teacherId: w.fx.teacher._id, ...overrides });
      const res = await w.sessions.studentA.post(APPLICATIONS, { subjectId: String(subject._id) });
      expect(res.status, JSON.stringify(overrides)).toBe(404);
    }
    expect(await Application.countDocuments({})).toBe(0);
  });

  it("a student who is already assigned cannot apply, and nobody can apply to a full subject", async () => {
    const taken = await makeSubject({ teacherId: w.fx.teacher._id, maxStudents: 1 });
    await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id, subject: taken });
    const another = await makeSubject({ teacherId: w.fx.teacher._id });

    // student A is assigned
    expect((await w.sessions.studentA.post(APPLICATIONS, { subjectId: String(another._id) })).status).toBe(409);
    // student B wants the only place of the full subject
    expect((await w.sessions.studentB.post(APPLICATIONS, { subjectId: String(taken._id) })).status).toBe(409);
    expect(await Application.countDocuments({ status: "pending" })).toBe(0);
  });
});

describe("S5 / decisions of the teacher", () => {
  it("a teacher can only accept a PENDING application", async () => {
    for (const status of ["withdrawn", "refused", "accepted"]) {
      const subject = await makeSubject({ teacherId: w.fx.teacher._id, maxStudents: 2 });
      const application = await makeApplication({ studentId: w.fx.student._id, subjectId: subject._id, status });
      const res = await w.sessions.teacherA.post(`/api/teacher/applications/${application._id}/accept`, {});
      expect(res.status, status).toBe(409);
    }
    expect(await Assignment.countDocuments({})).toBe(0);
  });

  it("a teacher cannot go beyond the capacity of a subject", async () => {
    const subject = await makeSubject({ teacherId: w.fx.teacher._id, maxStudents: 1 });
    const first = await makeApplication({ studentId: w.fx.student._id, subjectId: subject._id });
    const second = await makeApplication({ studentId: w.fx.studentWithoutAccount._id, subjectId: subject._id });

    expect((await w.sessions.teacherA.post(`/api/teacher/applications/${first._id}/accept`, {})).status).toBe(200);
    expect((await w.sessions.teacherA.post(`/api/teacher/applications/${second._id}/accept`, {})).status).toBe(409);
    expect((await Application.findById(second._id)).status).toBe("pending");
    expect(await Assignment.countDocuments({ subject: subject._id })).toBe(1);
  });
});

describe("S5 / the life of a subject cannot be shortcut", () => {
  it("a subject becomes visible to students only after the full review, and is then frozen", async () => {
    const { teacherA, admin, studentA } = w.sessions;
    const created = (await teacherA.post("/api/teacher/subjects", VALID_SUBJECT)).body.subject;
    const url = `/api/teacher/subjects/${created.id}`;
    const visible = async () => (await studentA.get(`/api/student/catalogue/${created.id}`)).status;

    expect(await visible()).toBe(404);
    expect((await teacherA.patch(url, { status: "validated" })).status).toBe(400);   // forged status
    expect((await admin.post(`/api/admin/subjects/${created.id}/validate`, {})).status).toBe(409); // a draft

    await teacherA.post(`${url}/submit`);
    expect((await admin.post(`/api/admin/subjects/${created.id}/validate`, {})).status).toBe(409); // review skipped
    expect((await teacherA.post(`/api/admin/subjects/${created.id}/validate`, {})).status).toBe(403); // not his role
    expect(await visible()).toBe(404);

    expect((await admin.post(`/api/admin/subjects/${created.id}/start-review`, {})).status).toBe(200);
    expect((await admin.post(`/api/admin/subjects/${created.id}/validate`, {})).status).toBe(200);
    expect(await visible()).toBe(200);

    expect((await teacherA.patch(url, { title: "Autre titre du sujet" })).status).toBe(409);
    expect((await teacherA.delete(url)).status).toBe(409);
    expect((await Subject.findById(created.id)).status).toBe("validated");
  });
});

describe("S5 / documents follow the order of the process", () => {
  it("the student cannot deposit before the supervisor's authorization", async () => {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });

    expect((await studentUpload(w.sessions.studentA, "final_thesis")).status).toBe(409);
    expect((await studentUpload(w.sessions.studentA, "plagiarism_report")).status).toBe(409);
    expect(await DocumentFile.countDocuments({})).toBe(0);

    expect((await teacherUpload(w.sessions.teacherA, assignment)).status).toBe(201);
    expect((await studentUpload(w.sessions.studentA, "final_thesis")).status).toBe(201);
  });

  it("a student without an assignment cannot deposit anything", async () => {
    expect((await studentUpload(w.sessions.studentA, "final_thesis")).status).toBe(409);
  });
});

describe("S5 / defenses cannot be forced", () => {
  async function readyAssignment() {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });
    await completeDossier(w, assignment);
    return assignment;
  }

  it("cannot be scheduled while the dossier is incomplete", async () => {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });
    await teacherUpload(w.sessions.teacherA, assignment); // only 1 document out of 3
    const resources = await makeDefenseResources();
    const res = await w.sessions.admin.post("/api/admin/defenses", scheduleBody(assignment, resources));
    expect(res.status).toBe(409);
    expect(await Defense.countDocuments({})).toBe(0);
  });

  it("cannot be scheduled with a doubled, ineligible or too small jury, or in the past", async () => {
    const assignment = await readyAssignment();
    const resources = await makeDefenseResources();
    const [a, b, c] = resources.jury.map((teacher) => String(teacher._id));
    const send = (overrides) => w.sessions.admin.post("/api/admin/defenses", scheduleBody(assignment, resources, overrides));

    expect((await send({ jury: [a, a, b] })).status).toBe(400);
    expect((await send({ jury: [a, b] })).status).toBe(400);
    expect((await send({ presidentId: String(w.fx.teacher._id) })).status).toBe(400); // not in the jury
    expect((await send({ date: iso(-2) })).status).toBe(400);

    await Teacher.updateOne({ _id: b }, { $set: { canBeJuryMember: false } });
    expect((await send({ jury: [a, b, c] })).status).toBe(409);
    expect(await Defense.countDocuments({})).toBe(0);
  });

  it("freezes the dossier once scheduled, and the report and the archive follow the order", async () => {
    const assignment = await readyAssignment();
    const resources = await makeDefenseResources();
    const { admin, studentA, teacherA } = w.sessions;

    const scheduled = await admin.post("/api/admin/defenses", scheduleBody(assignment, resources));
    expect(scheduled.status).toBe(201);
    const defenseId = scheduled.body.defense.id;

    // the documents are locked
    expect((await studentUpload(studentA, "final_thesis")).status).toBe(409);
    expect((await teacherUpload(teacherA, assignment)).status).toBe(409);
    const thesis = await DocumentFile.findOne({ type: "final_thesis" });
    expect((await admin.delete(`/api/admin/documents/${thesis._id}`, { comment: "Motif valable ici." })).status).toBe(409);

    // the defense is 30 days away: no completion, no report, no archive
    expect((await admin.post(`/api/admin/defenses/${defenseId}/complete`, {})).status).toBe(409);
    expect((await attach(admin.post(`/api/defenses/${defenseId}/report`), makePdf("pv"))).status).toBe(409);
    expect((await admin.post(`/api/admin/defenses/${defenseId}/archive`, {})).status).toBe(409);
    expect(await DocumentFile.countDocuments({ type: "defense_report" })).toBe(0);

    // cancelling gives the dossier back
    expect((await admin.post(`/api/admin/defenses/${defenseId}/cancel`, {})).status).toBe(200);
    expect((await studentUpload(studentA, "final_thesis", makePdf("v2"))).status).toBe(201);
  });
});

describe("S1 / accounts and sessions", () => {
  it("an account disabled by the administrator loses all access immediately", async () => {
    expect((await w.sessions.teacherA.get("/api/teacher/subjects")).status).toBe(200);
    expect((await w.sessions.admin.patch(`/api/admin/users/${w.fx.teacherUser._id}/status`, { status: "disabled" })).status).toBe(200);
    expect((await w.sessions.teacherA.get("/api/teacher/subjects")).status).toBe(401);
    expect((await w.sessions.teacherA.post("/api/teacher/subjects", VALID_SUBJECT)).status).toBe(401);
  });

  it("a session expires after its absolute lifetime, whatever the activity", async () => {
    expect((await w.sessions.studentA.get("/api/auth/me")).status).toBe(200);
    await Session.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await w.sessions.studentA.get("/api/auth/me")).status).toBe(401);
  });

  it("logging out destroys the session on the server, not only in the browser", async () => {
    expect(await Session.countDocuments({ user: w.fx.studentUser._id })).toBe(1);
    expect((await w.sessions.studentA.post("/api/auth/logout")).status).toBe(200);
    expect(await Session.countDocuments({ user: w.fx.studentUser._id })).toBe(0);
    expect((await w.sessions.studentA.get("/api/auth/me")).status).toBe(401);
  });
});