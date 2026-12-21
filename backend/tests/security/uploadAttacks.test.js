
// =====================================================
// backend/tests/security/uploadAttacks.test.js
// RULE: only a real, safe, complete PDF gets in; its name, type and
// location are chosen by the server; what comes out is a download that a
// browser will not run; a tampered file is never delivered.
// Everything is tried against the REAL student deposit route.
// Security file, section 4.
// =====================================================

import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import fs from "node:fs/promises";
import app from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { UPLOAD_CONFIG } from "../../src/config/uploads.js";
import { DOCUMENT_RULES } from "../../src/config/documents.js";
import { resolveStoredPath } from "../../src/services/fileStorage.service.js";
import { DocumentFile, AuditLog } from "../../src/models/index.js";
import {
  useWorld, makeAssignment, teacherUpload, attach, makePdf, download, bodyText, storedFiles,
} from "./world.js";
import { ORIGIN } from "../helpers.js";

const w = useWorld();
const URL = "/api/student/dossier/final_thesis";
let assignment;

// A dossier where the student may deposit: the authorization is there (1 stored file)
beforeEach(async () => {
  assignment = await makeAssignment({
    studentRecord: w.fx.student,
    teacherId: w.fx.teacher._id,
  });

  expect((await teacherUpload(w.sessions.teacherA, assignment)).status).toBe(201);
});

const upload = (buffer, options = {}) =>
  attach(
    w.sessions.studentA.post(URL),
    buffer,
    options.filename ?? "thesis.pdf",
    options.contentType
  );

// Nothing was added: no document, only the authorization file on the disk
async function expectNothingStored() {
  expect(await DocumentFile.countDocuments({ type: "final_thesis" })).toBe(0);
  expect(await storedFiles()).toHaveLength(1);
}

describe("S4 / refused files", () => {
  const REFUSED = [
    ["a text file named .pdf", Buffer.from("hello, I am not a PDF"), 415],
    ["a Windows executable renamed .pdf", Buffer.concat([Buffer.from("MZ"), Buffer.alloc(200, 0x90)]), 415],
    ["a Linux executable renamed .pdf", Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46]), Buffer.alloc(200)]), 415],
    ["an HTML page with a script", Buffer.from("<html><script>alert(1)</script></html>"), 415],
    ["an SVG image with a script", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 415],
    ["a ZIP archive", Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100)]), 415],
    ["a PNG image", Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]), 415],
    ["a PDF hidden behind other bytes", Buffer.concat([Buffer.from("GARBAGE"), makePdf()]), 415],
    ["a truncated PDF without its end marker", Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n"), 422],
    ["a PDF that runs JavaScript when opened", makePdf("x", "/OpenAction << /S /JavaScript /JS (app.alert(1)) >>"), 422],
    ["a PDF with a launch action", makePdf("x", "/OpenAction << /S /Launch /F (cmd.exe) >>"), 422],
    ["a PDF with a hidden script action", makePdf("x", "/AA << /O << /S /JS /JS (x) >> >>"), 422],
  ];

  for (const [name, buffer, status] of REFUSED) {
    it(`refuses ${name} (${status}) and stores nothing`, async () => {
      const res = await upload(buffer);
      expect(res.status).toBe(status);
      await expectNothingStored();
    });
  }

  it("refuses a file that is too large, whatever its content", async () => {
    const huge = Buffer.concat([
      makePdf(),
      Buffer.alloc(UPLOAD_CONFIG.MAX_BYTES + 100, 0x41),
    ]);

    expect((await upload(huge)).status).toBe(413);
    await expectNothingStored();
  });

  it("refuses an empty request, a wrong field name and several files", async () => {
    expect((await upload(Buffer.alloc(0), { filename: "empty.pdf" })).status).toBe(400);
    expect((await w.sessions.studentA.post(URL, {})).status).toBe(400);
    expect((await w.sessions.studentA.post(URL).attach("document", makePdf(), "a.pdf")).status).toBe(400);

    const two = await w.sessions.studentA.post(URL)
      .attach("file", makePdf(), "a.pdf")
      .attach("file", makePdf(), "b.pdf");

    expect(two.status).toBe(400);
    await expectNothingStored();
  });
});

describe("S4 / the server decides names and places", () => {
  it("never uses the name sent by the client, and never reveals where files are stored", async () => {
    const hostile = [
      "../../etc/passwd.pdf",
      "..\\..\\evil.pdf",
      "C:\\Windows\\system32\\x.pdf",
      '"><script>alert(1)</script>.pdf',
      `${"a".repeat(300)}.pdf`,
    ];

    for (const filename of hostile) {
      const res = await upload(makePdf(filename.slice(0, 5)), { filename });

      expect(res.status, filename.slice(0, 20)).toBe(201);

      const text = JSON.stringify(res.body);
      expect(text).not.toContain(env.UPLOAD_DIR);
      expect(text).not.toMatch(/[a-f0-9]{32}\.pdf/);
    }

    const document = await DocumentFile.findOne({ type: "final_thesis" });

    for (const version of document.versions) {
      expect(version.storedFileName).toMatch(/^[a-f0-9]{32}\.pdf$/);
      expect(version.originalFileName).not.toMatch(/[\\/]/);
      expect(version.originalFileName.startsWith(".")).toBe(false);
    }

    // Everything is inside the storage folder (the authorization + the 5 versions)
    for (const name of await storedFiles()) {
      expect(resolveStoredPath(name.split(/[\\/]/).pop()).startsWith(env.UPLOAD_DIR)).toBe(true);
    }
  });

  it("delivers files as downloads that a browser will not run, with a name the attacker cannot influence", async () => {
    await upload(makePdf("thesis"), {
      filename: '"><script>alert(1)</script>.pdf',
    });

    const document = await DocumentFile.findOne({ type: "final_thesis" });
    const res = await download(w.sessions.studentA, document._id);

    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="[a-z0-9._-]+"$/i);
    expect(res.headers["content-disposition"]).not.toMatch(/script|[<>]/i);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toMatch(/no-store/);
    expect(res.headers["content-type"]).toMatch(/application\/pdf/);
  });
});

describe("S4 / who may even start an upload", () => {
  it("answers visitors, other roles and forged requests BEFORE reading the file", async () => {
    // A small payload avoids ECONNRESET when the server rejects the request early.
    const payload = Buffer.concat([makePdf(), Buffer.alloc(1024, 0x41)]);

    expect(
      (await attach(request(app).post(URL).set("Origin", ORIGIN), payload)).status
    ).toBe(401);

    expect(
      (await attach(w.sessions.teacherA.post(URL), payload)).status
    ).toBe(403);

    expect(
      (await attach(w.sessions.admin.post(URL), payload)).status
    ).toBe(403);

    expect(
      (await attach(
        w.logins.studentA.agent.post(URL).set("Origin", ORIGIN),
        payload
      )).status
    ).toBe(403);

    const foreign = w.logins.studentA.agent
      .post(URL)
      .set("Origin", "http://evil.example")
      .set("X-CSRF-Token", w.logins.studentA.csrf);

    expect(
      (await attach(foreign, payload)).status
    ).toBe(403);

    await expectNothingStored();
  });
});

describe("S4 / versions and integrity", () => {
  it("keeps a limited number of versions: a document cannot be replaced forever", async () => {
    for (let i = 1; i <= DOCUMENT_RULES.MAX_VERSIONS; i++) {
      expect((await upload(makePdf(`v${i}`))).status, `version ${i}`).toBe(201);
    }

    expect((await upload(makePdf("one too many"))).status).toBe(409);

    const document = await DocumentFile.findOne({ type: "final_thesis" });

    expect(document.versions).toHaveLength(DOCUMENT_RULES.MAX_VERSIONS);
    expect(await storedFiles()).toHaveLength(DOCUMENT_RULES.MAX_VERSIONS + 1);
  });

  it("never delivers a file that was altered on the disk", async () => {
    await upload(makePdf("original"));

    const document = await DocumentFile.findOne({ type: "final_thesis" });

    await fs.writeFile(
      resolveStoredPath(document.versions[0].storedFileName),
      makePdf("TAMPERED")
    );

    const res = await download(w.sessions.studentA, document._id);

    expect(res.status).toBe(500);
    expect(bodyText(res)).toMatch(/integrity/i);
    expect(bodyText(res)).not.toContain("TAMPERED");

    const log = await AuditLog.findOne({
      action: "document.download",
      outcome: "failure",
    }).lean();

    expect(log.details).toMatchObject({ reason: "integrity_failure" });
  });
});
