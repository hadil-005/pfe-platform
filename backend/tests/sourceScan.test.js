// =====================================================
// backend/tests/sourceScan.test.js
// Scans the source code for patterns the team rules forbid (section 10 of
// the security requirements): dynamic code, secrets in logs, tokens built
// with Math.random, raw requests used as database filters, HTML injection
// in the frontend, browser storage, links that open a window without protection.
// Comment lines are ignored.
// =====================================================

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// ---------- CONFIGURATION ----------
const BACKEND_RULES = [
  { name: "eval()", pattern: /\beval\s*\(/ },
  { name: "new Function()", pattern: /new\s+Function\s*\(/ },
  { name: "$where (server-side JavaScript in queries)", pattern: /\$where/ },
  { name: "child_process", pattern: /child_process/ },
  { name: "TLS verification disabled", pattern: /rejectUnauthorized\s*:\s*false/ },
  { name: "sanitizeFilter turned off", pattern: /sanitizeFilter[^\n]{0,20}false/ },
  { name: "Math.random() (use crypto for anything secret)", pattern: /Math\.random\s*\(/ },
  {
    name: "error details sent to the client",
    pattern: /res\.(json|send|end)\([^)]*\b(err|error|e)\.(stack|message)\b/,
    allow: [/^backend\/src\/middleware\/errorHandler\.js$/],
  },
  {
    name: "request used directly as a database filter",
    pattern: /\.(find|findOne|findById|updateOne|updateMany|deleteOne|deleteMany|countDocuments)\(\s*req\.(body|query|params)\b/,
  },
  { name: "request internals written to the logs", pattern: /console\.\w+\([^)]*\breq\.(body|headers|cookies)\b/ },
  {
    name: "secret written to the logs",
    pattern: /console\.\w+\([^)]*[,(]\s*(password|passwordHash|token|tokenHash|secret|rawToken)\s*[,)]/,
    allow: [/^backend\/src\/utils\/mailer\.js$/],
  },
];

const FRONTEND_RULES = [
  { name: "dangerouslySetInnerHTML", pattern: /dangerouslySetInnerHTML/ },
  { name: "innerHTML assignment", pattern: /\.innerHTML\s*=/ },
  { name: "eval()", pattern: /\beval\s*\(/ },
  { name: "new Function()", pattern: /new\s+Function\s*\(/ },
  { name: "document.write", pattern: /document\.write/ },
  { name: "browser storage (the session lives in an HttpOnly cookie)", pattern: /\b(localStorage|sessionStorage)\b/ },
  { name: "javascript: URL", pattern: /javascript:/i },
];
const IGNORED_FOLDERS = ["node_modules", "dist", "storage", "coverage", ".git"];
// -----------------------------------

function listFiles(dir, extensions) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_FOLDERS.includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listFiles(full, extensions));
    else if (extensions.includes(path.extname(entry.name))) found.push(full);
  }
  return found;
}

const relativeName = (file) => path.relative(ROOT, file).split(path.sep).join("/");
const isComment = (line) => /^\s*(\/\/|\/\*|\*)/.test(line);

function scan(files, rules) {
  const violations = [];
  for (const file of files) {
    const name = relativeName(file);
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    for (const rule of rules) {
      if (rule.allow?.some((allowed) => allowed.test(name))) continue;
      lines.forEach((line, index) => {
        if (!isComment(line) && rule.pattern.test(line)) violations.push(`${name}:${index + 1} — ${rule.name}`);
      });
    }
  }
  return violations;
}

const backendFiles = listFiles(path.join(ROOT, "backend/src"), [".js"]).filter(
  (file) => !relativeName(file).startsWith("backend/src/seed/")
);
const frontendFiles = listFiles(path.join(ROOT, "frontend/src"), [".js", ".jsx"]);

describe("Source code scan", () => {
  it("finds the source files", () => {
    expect(backendFiles.length).toBeGreaterThan(20);
    expect(frontendFiles.length).toBeGreaterThan(20);
  });

  it("backend: contains none of the forbidden patterns", () => {
    expect(scan(backendFiles, BACKEND_RULES)).toEqual([]);
  });

  it("frontend: contains none of the forbidden patterns", () => {
    expect(scan(frontendFiles, FRONTEND_RULES)).toEqual([]);
  });

  it("frontend: every link that opens a new window has rel=noopener", () => {
    const violations = [];
    for (const file of frontendFiles) {
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, index) => {
        if (!/target\s*=\s*["{]\s*["']?_blank/.test(line)) return;
        const around = lines.slice(Math.max(0, index - 3), index + 4).join(" ");
        if (!/noopener/.test(around)) violations.push(`${relativeName(file)}:${index + 1}`);
      });
    }
    expect(violations).toEqual([]);
  });

  it("keeps secrets, dependencies and uploaded files out of Git", () => {
    const gitignore = path.join(ROOT, ".gitignore");
    expect(fs.existsSync(gitignore), "no .gitignore at the project root").toBe(true);
    const content = fs.readFileSync(gitignore, "utf8");
    expect(/(^|\/)\.env/m.test(content), ".env must be in .gitignore").toBe(true);
    expect(/node_modules/.test(content), "node_modules must be in .gitignore").toBe(true);
    expect(/storage/.test(content), "the storage folder must be in .gitignore").toBe(true);
  });
});