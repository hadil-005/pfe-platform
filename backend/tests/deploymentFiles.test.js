// =====================================================
// backend/tests/deploymentFiles.test.js
// The deployment files must stay consistent with the code:
//  - the database account of the application covers EVERY collection of the models
//    (and can only read and add to the audit log)
//  - the proxy sends exactly the content security policy defined in the code
//  - only the web server is reachable from the internet
//  - no secret is written in a file that goes to Git
// =====================================================

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import "../src/models/index.js";
import { SPA_CSP } from "../src/middleware/hardening.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// Windows line endings (\r\n) are turned into \n so that the checks behave the same everywhere
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");

const mongoInit = read("ops/mongo-init.js");
const compose = read("docker-compose.yml");
const envExample = read(".env.example");

describe("Database accounts (ops/mongo-init.js)", () => {
  it("lists exactly the collections of the models, except the audit log", () => {
    const listed = [...mongoInit.match(/const COLLECTIONS = \[([^\]]*)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    const actual = mongoose.modelNames().map((name) => mongoose.model(name).collection.collectionName);
    expect(actual).toContain("auditlogs");
    expect(listed).toEqual(actual.filter((name) => name !== "auditlogs").sort());
  });

  it("lets the application only read and add to the audit log", () => {
    expect(mongoInit).toMatch(/collection: "auditlogs" \}, actions: \["find", "insert", "listIndexes"\]/);
    expect(mongoInit.match(/auditlogs/g)).toHaveLength(2); // the comment and the single privilege line
  });

  it("gives the application account nothing but its restricted role, and takes every password from the environment", () => {
    expect(mongoInit).toMatch(/user: "pfe_app", pwd: process\.env\.MONGO_APP_PASSWORD, roles: \["pfeAppRole"\]/);
    expect(mongoInit.match(/pwd: process\.env\./g)).toHaveLength(3);
    expect(mongoInit).not.toMatch(/pwd: "/);
  });
});

describe("Reverse proxy (ops/Caddyfile)", () => {
  it("sends exactly the content security policy defined in the code", () => {
    expect(read("ops/Caddyfile")).toContain(`Content-Security-Policy "${SPA_CSP}"`);
  });

  it("limits the size of requests and forwards the API without adding headers of its own", () => {
    const caddy = read("ops/Caddyfile");
    expect(caddy).toMatch(/max_size 30MB/);
    expect(caddy).toMatch(/reverse_proxy api:5000/);
  });
});

describe("Containers (docker-compose.yml)", () => {
  it("opens only the web ports (the mail catcher is limited to this machine)", () => {
    const published = [...compose.matchAll(/^\s*ports:\s*\[(.*)\]/gm)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
    expect(published.length).toBeGreaterThan(0);
    for (const port of published) {
      expect(port, port).toMatch(/^(80:80|443:443|443:443\/udp|127\.0\.0\.1:\d+:\d+)$/);
    }
    expect(compose.match(/^\s*ports:/gm)).toHaveLength(2); // web and mailpit, nobody else
  });

  it("writes no secret in clear text", () => {
    for (const line of compose.split("\n").filter((l) => /(PASSWORD|SECRET|_PASS)\s*:/.test(l))) {
      expect(line, line).toMatch(/:\s*\$\{/);
    }
    for (const line of envExample.split("\n").filter((l) => /^[A-Z_]*(PASSWORD|SECRET|PASS)=/.test(l))) {
      expect(line, line).toMatch(/=$/); // empty in the example
    }
  });

  it("only uses variables that .env.example documents", () => {
    const used = new Set([...compose.matchAll(/\$\{([A-Z][A-Z0-9_]*)/g)].map((m) => m[1]));
    const documented = new Set([...envExample.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]));
    expect([...used].filter((name) => !documented.has(name))).toEqual([]);
  });

  it("runs the application as production with the restricted database account, not the administrator's", () => {
    expect(compose).toMatch(/NODE_ENV: production/);
    expect(compose).toMatch(/MONGODB_URI: mongodb:\/\/pfe_app:/);
    expect(compose).toMatch(/cap_drop: \["ALL"\]/);
    expect(compose).toMatch(/no-new-privileges:true/);
  });
});

describe("Images and Git", () => {
  it("builds the API as an unprivileged user in production mode", () => {
    const dockerfile = read("backend/Dockerfile");
    expect(dockerfile).toMatch(/^USER node$/m);
    expect(dockerfile).toMatch(/NODE_ENV=production/);
    expect(dockerfile).toMatch(/npm ci --omit=dev/);
    expect(dockerfile).toMatch(/HEALTHCHECK/);
  });

  it("builds the web image from the real build of the application", () => {
    const dockerfile = read("ops/web.Dockerfile");
    expect(dockerfile).toMatch(/npm run build/);
    expect(dockerfile).toMatch(/FROM caddy/);
  });

  it("keeps secrets, development data and tests out of the images, and personal data out of Git", () => {
    const backendIgnore = read("backend/.dockerignore");
    for (const entry of ["node_modules", ".env", "storage", "tests", "src/seed"]) expect(backendIgnore).toContain(entry);
    const rootIgnore = read(".dockerignore");
    for (const entry of ["node_modules", ".env", "backups", "imports"]) expect(rootIgnore).toContain(entry);
    const gitignore = read(".gitignore");
    for (const entry of ["backups", "imports"]) expect(gitignore, entry).toContain(entry);
  });

  it("provides the commands of the deployment guide", () => {
    const { scripts } = JSON.parse(read("backend/package.json"));
    for (const name of ["start", "create-admin", "db:indexes", "check:production", "mail:test", "import:records"]) {
      expect(scripts[name], name).toBeTruthy();
    }
  });
});

describe("Backup scripts", () => {
  it("stop at the first error, verify with checksums, and ask before replacing anything", () => {
    const backup = read("ops/backup.sh");
    expect(backup).toMatch(/set -euo pipefail/);
    expect(backup).toMatch(/mongodump/);
    expect(backup).toMatch(/sha256sum/);
    const restore = read("ops/restore.sh");
    expect(restore).toMatch(/set -euo pipefail/);
    expect(restore).toMatch(/sha256sum -c/);
    expect(restore).toMatch(/Type RESTORE/);
  });
});