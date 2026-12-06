// =====================================================
// backend/tests/uploads.test.js
// The upload module on its own, through a small test application:
// real-type detection, size limit, PDF checks, random names, path
// traversal, private storage, integrity, safe download, antivirus protocol.
// =====================================================

import { describe, it, expect, afterEach, vi } from "vitest";
import express from "express";
import request from "supertest";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { env } from "../src/config/env.js";
import { receiveFile } from "../src/middleware/upload.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { processUpload } from "../src/services/upload.service.js";
import {
  resolveStoredPath, hashStoredFile, verifyStoredFile, deleteFile, saveFile, sendStoredFile,
} from "../src/services/fileStorage.service.js";
import { sanitizeOriginalName, buildDownloadName } from "../src/utils/fileNames.js";

// ---------- A small application that only uploads and downloads ----------
const miniApp = express();
miniApp.post("/upload", receiveFile(), async (req, res) => {
  res.status(201).json(await processUpload(req.file));
});
miniApp.get("/download", async (req, res) => {
  await sendStoredFile(res, {
    storedName: req.query.name,
    downloadName: req.query.as ?? "memoire-test.pdf",
    mime: "application/pdf",
  });
});
miniApp.use(errorHandler);

// ---------- Helpers ----------
// A small but valid PDF (header, body, %%EOF at the end)
const makePdf = ({ body = "", padding = 0 } = {}) =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n${body}\n${"x".repeat(padding)}\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`,
    "latin1"
  );

const upload = (buffer, { filename = "memoire.pdf", contentType = "application/pdf", field = "file" } = {}) =>
  request(miniApp).post("/upload").attach(field, buffer, { filename, contentType });

const asFile = (buffer) => ({ buffer, size: buffer.length, originalname: "memoire.pdf" });

async function storedFiles() {
  try {
    return (await fs.readdir(env.UPLOAD_DIR, { recursive: true })).filter((name) => name.endsWith(".pdf"));
  } catch {
    return [];
  }
}

// Fake antivirus daemon speaking the ClamAV INSTREAM protocol
function startFakeScanner() {
  const received = [];
  const server = net.createServer((socket) => {
    let data = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      data = Buffer.concat([data, chunk]);
      const command = "zINSTREAM\0";
      if (data.length < command.length) return;

      let offset = command.length;
      const parts = [];
      while (offset + 4 <= data.length) {
        const length = data.readUInt32BE(offset);
        offset += 4;
        if (length === 0) {
          const payload = Buffer.concat(parts);
          received.push(payload);
          socket.end(payload.includes("FAKE-VIRUS-MARKER")
            ? "stream: Fake.Test.Signature FOUND\0"
            : "stream: OK\0");
          return;
        }
        if (offset + length > data.length) return; // wait for more data
        parts.push(data.subarray(offset, offset + length));
        offset += length;
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () =>
      resolve({
        port: server.address().port,
        received,
        close: () => new Promise((done) => server.close(done)),
      })
    );
  });
}

afterEach(async () => {
  // SAFETY: only ever empty the temporary test folder
  if (!env.UPLOAD_DIR.includes("pfe-test-uploads")) {
    throw new Error(`Refusing to clean "${env.UPLOAD_DIR}": it is not a test folder.`);
  }
  await fs.rm(env.UPLOAD_DIR, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("Accepted files", () => {
  it("accepts a valid PDF and stores it privately with its fingerprint", async () => {
    const pdf = makePdf();
    const res = await upload(pdf);
    expect(res.status).toBe(201);

    expect(res.body.storedName).toMatch(/^[a-f0-9]{32}\.pdf$/);
    expect(res.body.mimeType).toBe("application/pdf");
    expect(res.body.sizeBytes).toBe(pdf.length);
    expect(res.body.sha256).toBe(crypto.createHash("sha256").update(pdf).digest("hex"));
    expect(res.body.scanned).toBe(false);

    const fullPath = resolveStoredPath(res.body.storedName);
    expect(fullPath.startsWith(path.resolve(env.UPLOAD_DIR) + path.sep)).toBe(true);
    expect((await fs.readFile(fullPath)).equals(pdf)).toBe(true);
  });

  it("gives every file a different random name", async () => {
    const names = new Set();
    for (let i = 0; i < 5; i++) names.add((await upload(makePdf())).body.storedName);
    expect(names.size).toBe(5);
  });

  it("decides by the content: the file name and declared type are ignored", async () => {
    const res = await upload(makePdf(), { filename: "notes.txt", contentType: "text/plain" });
    expect(res.status).toBe(201);
    expect(res.body.mimeType).toBe("application/pdf");
  });

  it("does not trust the file name: no path ever reaches the disk", async () => {
    for (const filename of ["../../etc/passwd.pdf", "..\\..\\evil.pdf", "C:\\Windows\\system32\\x.pdf"]) {
      const res = await upload(makePdf(), { filename });
      expect(res.status).toBe(201);
      expect(res.body.storedName).toMatch(/^[a-f0-9]{32}\.pdf$/);
      expect(res.body.originalName).not.toMatch(/[\\/]/);
      expect(res.body.originalName.startsWith(".")).toBe(false);
    }
    // Everything stored is inside the storage folder
    expect((await storedFiles()).length).toBe(3);
  });
});

describe("Refused files", () => {
  it("refuses a text file with a .pdf name and a PDF content type", async () => {
    const res = await upload(Buffer.from("hello, I am not a PDF"));
    expect(res.status).toBe(415);
    expect(await storedFiles()).toEqual([]);
  });

  it("refuses an executable disguised as a PDF", async () => {
    const exe = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(200, 0x90)]);
    expect((await upload(exe, { filename: "report.pdf" })).status).toBe(415);
  });

  it("requires the PDF signature at the very beginning", async () => {
    const withGarbage = Buffer.concat([Buffer.from("GARBAGE"), makePdf()]);
    expect((await upload(withGarbage)).status).toBe(415);
    expect(await storedFiles()).toEqual([]);
  });

  it("refuses an empty file", async () => {
    expect((await upload(Buffer.alloc(0), { filename: "empty.pdf" })).status).toBe(400);
  });

  it("refuses a file that is too large, whatever its content", async () => {
    const huge = Buffer.concat([makePdf(), Buffer.alloc(1024 * 1024 + 100, 0x41)]);
    const res = await upload(huge);
    expect(res.status).toBe(413);
    expect(await storedFiles()).toEqual([]);
  });

  it("refuses a truncated PDF", async () => {
    const truncated = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n");
    const res = await upload(truncated);
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/incomplete|corrupted/i);
  });

  it("refuses PDFs with scripts or launch actions", async () => {
    const scripts = [
      "/OpenAction << /S /JavaScript /JS (app.alert(1)) >>",
      "/AA << /O << /S /JS /JS (x) >> >>",
      "/OpenAction << /S /Launch /F (cmd.exe) >>",
    ];
    for (const body of scripts) {
      expect((await upload(makePdf({ body }))).status).toBe(422);
    }
    expect(await storedFiles()).toEqual([]);
  });

  it("does not refuse ordinary words that only look like those names", async () => {
    const res = await upload(makePdf({ body: "/Title (About JavaScript and JS tools)" }));
    expect(res.status).toBe(201);
  });

  it("refuses requests without a file, with another field name, or with several files", async () => {
    expect((await request(miniApp).post("/upload").send({ a: 1 })).status).toBe(400);
    expect((await upload(makePdf(), { field: "document" })).status).toBe(400);

    const two = await request(miniApp).post("/upload")
      .attach("file", makePdf(), "a.pdf").attach("file", makePdf(), "b.pdf");
    expect(two.status).toBe(400);
    expect(await storedFiles()).toEqual([]);
  });

  it("answers with a clean message and no technical detail", async () => {
    const res = await upload(Buffer.from("not a pdf"));
    expect(res.body).toEqual({ status: "error", message: expect.stringMatching(/Unsupported file type/) });
  });
});

describe("File names", () => {
  it("cleans the original name for display", () => {
    expect(sanitizeOriginalName("C:\\fakepath\\mémoire.pdf")).toBe("mémoire.pdf");
    expect(sanitizeOriginalName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeOriginalName("..hidden.pdf")).toBe("hidden.pdf");
    expect(sanitizeOriginalName('a\u0000b<c>"d.pdf')).toBe("abcd.pdf");
    expect(sanitizeOriginalName("")).toBe("document");
    expect(sanitizeOriginalName("x".repeat(400)).length).toBe(255);
  });

  it("restores accents sent as UTF-8 bytes read as latin1", () => {
    const asMulterSeesIt = Buffer.from("mémoire final.pdf", "utf8").toString("latin1");
    expect(sanitizeOriginalName(asMulterSeesIt)).toBe("mémoire final.pdf");
  });

  it("builds a safe ASCII download name", () => {
    expect(buildDownloadName(["Mémoire final", "E2026-001"], "pdf")).toBe("memoire-final-e2026-001.pdf");
    expect(buildDownloadName(['"; rm -rf /\r\n', "x"], "pdf")).toBe("rm-rf-x.pdf");
    expect(buildDownloadName([""], "pdf")).toBe("document.pdf");
  });
});

describe("Storage", () => {
  it("refuses any stored name that is not exactly a name we generate", () => {
    const bad = [
      "../../etc/passwd",
      "abc.pdf",
      `${"a".repeat(32)}.exe`,
      `${"a".repeat(32)}.pdf/../x`,
      `../${"a".repeat(32)}.pdf`,
      "",
      null,
      undefined,
      42,
    ];
    for (const name of bad) expect(() => resolveStoredPath(name)).toThrow();
    expect(() => resolveStoredPath(`${"a".repeat(32)}.pdf`)).not.toThrow();
  });

  it("verifies integrity and detects a modified file", async () => {
    const { storedName, sha256 } = (await upload(makePdf())).body;
    expect(await hashStoredFile(storedName)).toBe(sha256);
    expect(await verifyStoredFile(storedName, sha256)).toBe(true);

    await fs.appendFile(resolveStoredPath(storedName), "tampered");
    expect(await verifyStoredFile(storedName, sha256)).toBe(false);
  });

  it("deletes a file, and deleting twice is harmless", async () => {
    const { storedName } = (await upload(makePdf())).body;
    await deleteFile(storedName);
    await deleteFile(storedName);
    expect(await storedFiles()).toEqual([]);
    expect(await verifyStoredFile(storedName, "0".repeat(64))).toBe(false);
  });

  it("never overwrites an existing file", async () => {
    const storedName = await saveFile(makePdf(), "pdf");
    const fullPath = resolveStoredPath(storedName);
    await expect(fs.writeFile(fullPath, "x", { flag: "wx" })).rejects.toMatchObject({ code: "EEXIST" });
  });
});

describe("Download", () => {
  it("delivers the file as a download with safe headers", async () => {
    const pdf = makePdf();
    const { storedName } = (await upload(pdf)).body;

    const res = await request(miniApp)
      .get("/download").query({ name: storedName })
      .buffer(true).parse((response, callback) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="memoire-test.pdf"');
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(res.body.equals(pdf)).toBe(true);
  });

  it("refuses path traversal and unsafe download names", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { storedName } = (await upload(makePdf())).body;

    const traversal = await request(miniApp).get("/download").query({ name: "../../../etc/passwd" });
    expect(traversal.status).toBe(500);
    expect(traversal.text).not.toMatch(/root:/);

    const unsafe = await request(miniApp).get("/download").query({ name: storedName, as: 'a"; evil=1' });
    expect(unsafe.status).toBe(500);
  });

  it("answers 404 when the file is missing on the disk", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(miniApp).get("/download").query({ name: `${"b".repeat(32)}.pdf` });
    expect(res.status).toBe(404);
  });
});

describe("Antivirus", () => {
  it("sends the whole file to the scanner in the ClamAV format and accepts a clean answer", async () => {
    const scanner = await startFakeScanner();
    const pdf = makePdf({ padding: 200_000 }); // several chunks
    const result = await processUpload(asFile(pdf), { scanner: { host: "127.0.0.1", port: scanner.port } });
    await scanner.close();

    expect(result.scanned).toBe(true);
    expect(scanner.received).toHaveLength(1);
    expect(scanner.received[0].equals(pdf)).toBe(true);
  });

  it("refuses an infected file and stores nothing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const scanner = await startFakeScanner();
    const infected = makePdf({ body: "FAKE-VIRUS-MARKER" });

    await expect(
      processUpload(asFile(infected), { scanner: { host: "127.0.0.1", port: scanner.port } })
    ).rejects.toMatchObject({ statusCode: 422, reason: "malware_detected" });
    await scanner.close();
    expect(await storedFiles()).toEqual([]);
  });

  it("refuses the upload when the scanner cannot be reached (fail closed)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const scanner = await startFakeScanner();
    const { port } = scanner;
    await scanner.close(); // nobody listens anymore

    await expect(
      processUpload(asFile(makePdf()), { scanner: { host: "127.0.0.1", port } })
    ).rejects.toMatchObject({ statusCode: 503, reason: "scanner_unavailable" });
    expect(await storedFiles()).toEqual([]);
  });

  it("skips the scan when no antivirus is configured", async () => {
    const result = await processUpload(asFile(makePdf()));
    expect(result.scanned).toBe(false);
  });
});

describe("Reasons for the audit log", () => {
  it("attaches a short reason to every refusal", async () => {
    const cases = [
      [Buffer.alloc(0), "empty_file"],
      [Buffer.from("not a pdf"), "unsupported_type"],
      [Buffer.from("%PDF-1.4 cut"), "pdf_incomplete"],
      [makePdf({ body: "/S /JavaScript" }), "pdf_active_content"],
    ];
    for (const [buffer, reason] of cases) {
      await expect(processUpload(asFile(buffer))).rejects.toMatchObject({ reason });
    }
    await expect(processUpload(null)).rejects.toMatchObject({ reason: "no_file" });
  });
});