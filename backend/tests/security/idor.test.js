// =====================================================
// backend/tests/security/idor.test.js
// RULE: nobody can read or change a resource that belongs to someone
// else. The answer is 404 (never 403), and it is IDENTICAL to the answer
// for an identifier that does not exist: the attacker learns nothing,
// not even that the resource exists. Nothing changes in the database.
// Security file, section 2.
// =====================================================

import { describe, it, expect } from "vitest";
import { Subject, Application, Assignment, DocumentFile } from "../../src/models/index.js";
import {
  useWorld, VALID_SUBJECT, GHOST_ID, makeSubject, makeApplication, makeAssignment,
  completeDossier, teacherUpload, download, bodyText, makePdf, storedFiles,
} from "./world.js";

const w = useWorld();

describe("S2 / IDOR between teachers", () => {
  it("a teacher cannot read, edit, submit or delete the subject of another teacher", async () => {
    const { teacherA, teacherB } = w.sessions;
    const created = (await teacherA.post("/api/teacher/subjects", VALID_SUBJECT)).body.subject;
    const url = `/api/teacher/subjects/${created.id}`;
    const ghost = `/api/teacher/subjects/${GHOST_ID}`;

    const attempts = [
      [await teacherB.get(url), await teacherB.get(ghost)],
      [await teacherB.patch(url, { title: "Titre pirate du sujet" }), await teacherB.patch(ghost, { title: "Titre pirate du sujet" })],
      [await teacherB.post(`${url}/submit`), await teacherB.post(`${ghost}/submit`)],
      [await teacherB.delete(url), await teacherB.delete(ghost)],
    ];
    for (const [foreign, missing] of attempts) {
      expect(foreign.status).toBe(404);
      expect(foreign.body).toEqual(missing.body); // indistinguishable from "does not exist"
    }

    const stored = await Subject.findById(created.id);
    expect(stored.title).toBe(VALID_SUBJECT.title);
    expect(stored.status).toBe("draft");
    expect((await teacherB.get("/api/teacher/subjects")).body.items).toHaveLength(0);
  });

  it("a teacher cannot accept, refuse or even list the applications of another teacher's subject", async () => {
    const { teacherB } = w.sessions;
    const subject = await makeSubject({ teacherId: w.fx.teacher._id });
    const application = await makeApplication({ studentId: w.fx.student._id, subjectId: subject._id });
    const url = `/api/teacher/applications/${application._id}`;

    for (const action of ["accept", "refuse"]) {
      expect((await teacherB.post(`${url}/${action}`, {})).status, action).toBe(404);
    }
    expect((await teacherB.get(`/api/teacher/applications?subject=${subject._id}`)).status).toBe(404);
    expect((await teacherB.get("/api/teacher/applications")).body.items).toHaveLength(0);

    expect((await Application.findById(application._id)).status).toBe("pending");
    expect(await Assignment.countDocuments({})).toBe(0);
  });

  it("a teacher cannot deposit a document in the dossier of another teacher's student", async () => {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });
    const res = await teacherUpload(w.sessions.teacherB, assignment);
    expect(res.status).toBe(404);
    expect(await DocumentFile.countDocuments({})).toBe(0);
    expect(await storedFiles()).toEqual([]);
    expect((await w.sessions.teacherB.get("/api/teacher/dossiers")).body.items).toHaveLength(0);
  });
});

describe("S2 / IDOR between students", () => {
  it("a student cannot withdraw or see the application of another student", async () => {
    const { studentA, studentB } = w.sessions;
    const subject = await makeSubject({ teacherId: w.fx.teacher._id });
    const created = (await studentA.post("/api/student/applications", { subjectId: String(subject._id) })).body.application;

    const foreign = await studentB.post(`/api/student/applications/${created.id}/withdraw`);
    const missing = await studentB.post(`/api/student/applications/${GHOST_ID}/withdraw`);
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);

    expect((await Application.findById(created.id)).status).toBe("pending");
    expect((await studentB.get("/api/student/applications")).body.items).toHaveLength(0);
  });
});

describe("S2 / IDOR on documents", () => {
  async function dossierOfA() {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });
    return completeDossier(w, assignment);
  }

  it("another student or another teacher cannot download any document of the dossier", async () => {
    const ids = await dossierOfA();
    const ghost = await download(w.sessions.studentB, GHOST_ID);

    for (const attacker of ["studentB", "teacherB"]) {
      for (const [type, id] of Object.entries(ids)) {
        const res = await download(w.sessions[attacker], id);
        expect(res.status, `${attacker} ${type}`).toBe(404);
        expect(bodyText(res)).toBe(bodyText(ghost)); // same answer as for a missing document
      }
      // asking for a specific version does not help
      expect((await download(w.sessions[attacker], ids.final_thesis, "?version=1")).status).toBe(404);
    }
  });

  it("the people who ARE allowed do get the file (the rule is not simply 'refuse everybody')", async () => {
    const ids = await dossierOfA();
    for (const viewer of ["studentA", "teacherA", "admin"]) {
      const res = await download(w.sessions[viewer], ids.final_thesis);
      expect(res.status, viewer).toBe(200);
      expect(Buffer.isBuffer(res.body) && res.body.length > 0).toBe(true);
    }
  });
});

describe("S2 / IDOR on notifications", () => {
  it("a user can neither read nor mark as read the notifications of someone else", async () => {
    // Student A applies: teacher A receives a notification
    const subject = await makeSubject({ teacherId: w.fx.teacher._id });
    const applied = await w.sessions.studentA.post("/api/student/applications", { subjectId: String(subject._id) });
    expect(applied.status).toBe(201);

    const mine = (await w.sessions.teacherA.get("/api/notifications")).body.items;
    expect(mine.length).toBeGreaterThan(0);
    const id = mine[0].id ?? mine[0]._id;

    expect((await w.sessions.teacherB.get("/api/notifications")).body.items).toHaveLength(0);
    const foreign = await w.sessions.teacherB.post(`/api/notifications/${id}/read`, {});
    const missing = await w.sessions.teacherB.post(`/api/notifications/${GHOST_ID}/read`, {});
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
    expect((await w.sessions.teacherA.post(`/api/notifications/${id}/read`, {})).status).toBe(200);
  });
});

describe("S2 / what a student must never see", () => {
  it("a student gets 404 for every subject that is not validated, by exact identifier", async () => {
    for (const status of ["draft", "submitted", "under_review", "to_modify", "refused", "closed"]) {
      const subject = await makeSubject({ teacherId: w.fx.teacher._id, status });
      expect((await w.sessions.studentB.get(`/api/student/catalogue/${subject._id}`)).status, status).toBe(404);
    }
  });
});