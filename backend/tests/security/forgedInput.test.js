// =====================================================
// backend/tests/security/forgedInput.test.js
// RULE: the server decides identity, status, ownership and the quota
// slots. Whatever a client sends for those is refused, and nothing is
// created or changed. Also: malformed identifiers, injection operators,
// oversized text, and cross-site requests (CSRF).
// Security file, sections 3 and 7.
// =====================================================

import { describe, it, expect } from "vitest";
import { Subject, Application, Room, User, DocumentFile } from "../../src/models/index.js";
import {
  useWorld, VALID_SUBJECT, GHOST_ID, makeSubject, makeApplication, makeAssignment,
  teacherUpload, studentUpload, attach, makePdf,
} from "./world.js";
import { ORIGIN } from "../helpers.js";

const w = useWorld();

describe("S3 / mass assignment: fields only the server may decide", () => {
  it("refuses forged fields when a teacher creates or edits a subject", async () => {
    const { teacherA } = w.sessions;
    const extras = [
      { status: "validated" }, { teacher: String(w.fx.teacherWithoutAccount._id) }, { slot: 1 },
      { reviewComment: "approved" }, { reviewedBy: String(w.fx.admin._id) }, { statusHistory: [] },
      { academicYear: "2020-2021" }, { _id: GHOST_ID }, { createdAt: "2020-01-01" },
    ];
    for (const extra of extras) {
      const res = await teacherA.post("/api/teacher/subjects", { ...VALID_SUBJECT, ...extra });
      expect(res.status, JSON.stringify(extra)).toBe(400);
    }
    expect(await Subject.countDocuments({})).toBe(0);

    const created = (await teacherA.post("/api/teacher/subjects", VALID_SUBJECT)).body.subject;
    for (const extra of extras) {
      const res = await teacherA.patch(`/api/teacher/subjects/${created.id}`, { title: "Nouveau titre valide", ...extra });
      expect(res.status, `PATCH ${JSON.stringify(extra)}`).toBe(400);
    }
    expect((await Subject.findById(created.id)).title).toBe(VALID_SUBJECT.title);
  });

  it("refuses a forged identity, status or slot in an application", async () => {
    const subject = await makeSubject({ teacherId: w.fx.teacher._id });
    const extras = [
      { student: String(w.fx.studentWithoutAccount._id) }, { status: "accepted" }, { slot: 1 },
      { academicYear: "2020-2021" }, { decidedBy: String(w.fx.admin._id) },
    ];
    for (const extra of extras) {
      const res = await w.sessions.studentA.post("/api/student/applications", { subjectId: String(subject._id), ...extra });
      expect(res.status, JSON.stringify(extra)).toBe(400);
    }
    expect(await Application.countDocuments({})).toBe(0);
  });

  it("refuses extra fields in the decisions of teachers and administrators", async () => {
    const subject = await makeSubject({ teacherId: w.fx.teacher._id });
    const application = await makeApplication({ studentId: w.fx.student._id, subjectId: subject._id });
    for (const extra of [{ status: "accepted" }, { seat: 1 }, { assignment: GHOST_ID }, { student: GHOST_ID }]) {
      for (const action of ["accept", "refuse"]) {
        const res = await w.sessions.teacherA.post(`/api/teacher/applications/${application._id}/${action}`, extra);
        expect(res.status, `${action} ${JSON.stringify(extra)}`).toBe(400);
      }
    }
    expect((await Application.findById(application._id)).status).toBe("pending");

    expect((await w.sessions.admin.post(`/api/admin/subjects/${subject._id}/validate`, { status: "validated" })).status).toBe(400);
  });

  it("an administrator cannot change a role, an e-mail or a password through the status route", async () => {
    const url = `/api/admin/users/${w.fx.studentUser._id}/status`;
    for (const extra of [{ role: "admin" }, { email: "x@evil.example" }, { passwordHash: "x" }, { student: GHOST_ID }]) {
      expect((await w.sessions.admin.patch(url, { status: "active", ...extra })).status, JSON.stringify(extra)).toBe(400);
    }
    // only "active" and "disabled" exist as choices
    expect((await w.sessions.admin.patch(url, { status: "pending" })).status).toBe(400);
    const user = await User.findById(w.fx.studentUser._id);
    expect(user.role).toBe("student");
    expect(user.email).toBe(w.fx.student.email);
  });
});

describe("S3 / forged documents", () => {
  it("a student cannot choose the type or the owner of a document", async () => {
    // The type is part of the address and limited to the two student documents
    for (const type of ["defense_authorization", "defense_report", "__proto__", "constructor", "FINAL_THESIS"]) {
      expect((await studentUpload(w.sessions.studentA, type)).status, type).toBe(400);
    }
    expect((await teacherUpload(w.sessions.teacherA, { _id: "not-an-id" })).status).toBe(400);
  });

  it("ignores extra form fields: the owner, the type and the assignment come from the session", async () => {
    const assignment = await makeAssignment({ studentRecord: w.fx.student, teacherId: w.fx.teacher._id });
    const other = await makeAssignment({ studentRecord: w.fx.studentWithoutAccount, teacherId: w.fx.teacherWithoutAccount._id });
    expect((await teacherUpload(w.sessions.teacherA, assignment)).status).toBe(201);

    const res = await attach(w.sessions.studentA.post("/api/student/dossier/final_thesis"), makePdf("thesis"))
      .field("student", String(w.fx.studentWithoutAccount._id))
      .field("type", "defense_authorization")
      .field("assignment", String(other._id));
    expect(res.status).toBe(201);

    const document = await DocumentFile.findOne({ type: "final_thesis" });
    expect(String(document.assignment)).toBe(String(assignment._id));
    expect(String(document.student)).toBe(String(w.fx.student._id));
    expect(await DocumentFile.countDocuments({ assignment: other._id })).toBe(0);
  });
});

describe("S3 / malformed identifiers are refused with 400 on every route that has one", () => {
  const bad = "not-an-id";
  const cases = [
    ["teacherA", "get", `/api/teacher/subjects/${bad}`],
    ["teacherA", "patch", `/api/teacher/subjects/${bad}`, { title: "Nouveau titre valide" }],
    ["teacherA", "delete", `/api/teacher/subjects/${bad}`],
    ["teacherA", "post", `/api/teacher/subjects/${bad}/submit`],
    ["admin", "get", `/api/admin/subjects/${bad}`],
    ["admin", "post", `/api/admin/subjects/${bad}/validate`, {}],
    ["studentA", "get", `/api/student/catalogue/${bad}`],
    ["studentA", "post", `/api/student/applications/${bad}/withdraw`],
    ["teacherA", "post", `/api/teacher/applications/${bad}/accept`, {}],
    ["teacherA", "post", `/api/teacher/applications/${bad}/refuse`, {}],
    ["teacherA", "post", `/api/teacher/dossiers/${bad}/authorization`],
    ["studentA", "get", `/api/documents/${bad}/download`],
    ["admin", "delete", `/api/admin/documents/${bad}`, { comment: "Motif valable ici." }],
    ["studentA", "post", `/api/notifications/${bad}/read`, {}],
    ["admin", "get", `/api/admin/defenses/${bad}`],
    ["admin", "patch", `/api/admin/defenses/${bad}`, { adminNotes: "x" }],
    ["admin", "post", `/api/admin/defenses/${bad}/cancel`, {}],
    ["admin", "post", `/api/admin/defenses/${bad}/complete`, {}],
    ["admin", "post", `/api/admin/defenses/${bad}/archive`, {}],
    ["admin", "post", `/api/defenses/${bad}/report`],
    ["teacherA", "post", `/api/defenses/${bad}/report`],
    ["admin", "patch", `/api/admin/users/${bad}/status`, { status: "disabled" }],
    ["admin", "post", `/api/admin/users/${bad}/send-activation`, {}],
    ["admin", "patch", `/api/admin/rooms/${bad}`, { name: "Salle valide" }],
    ["admin", "delete", `/api/admin/rooms/${bad}`],
    ["admin", "patch", `/api/admin/time-slots/${bad}`, { label: "Créneau" }],
    ["admin", "delete", `/api/admin/time-slots/${bad}`],
    ["admin", "patch", `/api/admin/jury-teachers/${bad}`, { canBeJuryMember: true }],
  ];

  it("answers 400 and touches nothing", async () => {
    const failures = [];
    for (const [who, method, url, body] of cases) {
      const res = await w.sessions[who][method](url, body);
      if (res.status !== 400) failures.push(`${who} ${method.toUpperCase()} ${url} -> ${res.status}`);
    }
    expect(failures).toEqual([]);
  });
});

describe("S3 / injection and oversized values", () => {
  it("refuses database operators in the body of every kind of request", async () => {
    const attacks = [
      ["studentA", "post", "/api/student/applications", { subjectId: { $ne: null } }],
      ["studentA", "post", "/api/student/applications", { subjectId: GHOST_ID, motivation: { $gt: "" } }],
      ["teacherA", "post", "/api/teacher/subjects", { ...VALID_SUBJECT, title: { $ne: null } }],
      ["teacherA", "post", `/api/teacher/applications/${GHOST_ID}/accept`, { comment: { $ne: null } }],
      ["admin", "post", `/api/admin/subjects/${GHOST_ID}/refuse`, { comment: { $regex: ".*" } }],
      ["admin", "patch", `/api/admin/users/${GHOST_ID}/status`, { status: { $ne: "x" } }],
      ["admin", "post", "/api/admin/rooms", { name: { $ne: null } }],
      ["admin", "post", "/api/admin/defenses", { assignmentId: { $ne: null } }],
    ];
    const failures = [];
    for (const [who, method, url, body] of attacks) {
      const res = await w.sessions[who][method](url, body);
      if (res.status !== 400) failures.push(`${method.toUpperCase()} ${url} -> ${res.status}`);
    }
    expect(failures).toEqual([]);
  });

  it("refuses database operators and repeated parameters in the address", async () => {
    const attacks = [
      ["studentA", "/api/student/catalogue?teacher[$ne]=x"],
      ["studentA", "/api/student/catalogue?q[$regex]=.*"],
      ["admin", "/api/admin/users?role[$ne]=admin"],
      ["admin", "/api/admin/users?status=pending&status=active"],
      ["admin", "/api/admin/audit/events?action[$ne]=x"],
      ["admin", "/api/admin/defenses?status[$ne]=x"],
      ["teacherA", "/api/teacher/applications?status[$ne]=x"],
    ];
    const failures = [];
    for (const [who, url] of attacks) {
      const res = await w.sessions[who].get(url);
      if (res.status !== 400) failures.push(`${url} -> ${res.status}`);
    }
    expect(failures).toEqual([]);
  });

  it("refuses text that is longer than the limits", async () => {
    const subject = await makeSubject({ teacherId: w.fx.teacher._id });
    const long = (n) => "x".repeat(n);
    const tooLong = [
      ["teacherA", "post", "/api/teacher/subjects", { ...VALID_SUBJECT, title: long(201) }],
      ["teacherA", "post", "/api/teacher/subjects", { ...VALID_SUBJECT, description: long(5001) }],
      ["studentA", "post", "/api/student/applications", { subjectId: String(subject._id), motivation: long(1501) }],
      ["admin", "post", `/api/admin/subjects/${GHOST_ID}/refuse`, { comment: long(1001) }],
      ["admin", "post", `/api/admin/defenses/${GHOST_ID}/cancel`, { comment: long(1001) }],
      ["admin", "delete", `/api/admin/documents/${GHOST_ID}`, { comment: long(1001) }],
    ];
    const failures = [];
    for (const [who, method, url, body] of tooLong) {
      const res = await w.sessions[who][method](url, body);
      if (res.status !== 400) failures.push(`${method.toUpperCase()} ${url} -> ${res.status}`);
    }
    expect(failures).toEqual([]);
    expect((await w.sessions.studentA.get(`/api/student/catalogue?q=${long(101)}`)).status).toBe(400);
  });
});

describe("S7 / CSRF: a state-changing request needs the token AND an allowed origin", () => {
  const cases = [
    ["admin", "post", "/api/admin/rooms", { name: "Salle CSRF" }],
    ["admin", "post", "/api/admin/accounts/provision", {}],
    ["admin", "post", "/api/admin/users/send-activation", {}],
    ["admin", "patch", `/api/admin/users/${GHOST_ID}/status`, { status: "disabled" }],
    ["admin", "delete", `/api/admin/documents/${GHOST_ID}`, { comment: "Motif valable ici." }],
    ["admin", "post", `/api/admin/defenses/${GHOST_ID}/cancel`, {}],
    ["teacherA", "post", "/api/teacher/subjects", VALID_SUBJECT],
    ["teacherA", "post", `/api/teacher/applications/${GHOST_ID}/accept`, {}],
    ["studentA", "post", "/api/student/applications", { subjectId: GHOST_ID }],
    ["studentA", "post", `/api/notifications/${GHOST_ID}/read`, {}],
    ["studentA", "post", "/api/auth/logout", {}],
  ];

  it("refuses a request without the token, with a wrong token, with another user's token, or from another site", async () => {
    const failures = [];
    for (const [who, method, url, body] of cases) {
      const { agent, csrf } = w.logins[who];
      const strangerToken = who === "teacherB" ? w.logins.admin.csrf : w.logins.teacherB.csrf;
      const variants = {
        "no token": (req) => req.set("Origin", ORIGIN),
        "wrong token": (req) => req.set("Origin", ORIGIN).set("X-CSRF-Token", "wrong-token-value"),
        "token of another user": (req) => req.set("Origin", ORIGIN).set("X-CSRF-Token", strangerToken),
        "foreign site, right token": (req) => req.set("Origin", "http://evil.example").set("X-CSRF-Token", csrf),
      };
      for (const [name, prepare] of Object.entries(variants)) {
        const res = await prepare(agent[method](url)).send(body);
        if (res.status !== 403) failures.push(`${who} ${method.toUpperCase()} ${url} [${name}] -> ${res.status}`);
      }
    }
    expect(failures).toEqual([]);
    expect(await Room.countDocuments({})).toBe(0);
    // the sessions are still alive: none of the attempts logged anybody out
    expect((await w.sessions.studentA.get("/api/auth/me")).status).toBe(200);
  });
});