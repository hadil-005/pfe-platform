# Security test matrix

Each requirement of the security document, and the automated tests that prove it.
Run everything security-related with:  `cd backend` then `npm run test:security`.

| Section | Requirement | Where it is proven |
|---|---|---|
| 1 | Sessions: random token, hashed in the database, HttpOnly cookie, idle and absolute expiry, logout destroys the session | `auth.test.js`, `security/businessRules.test.js` (S1) |
| 1 | Brute force: lockout after 5 failures, rate limits | `auth.test.js` (the limiter itself is off in tests: check by hand, see Day 29) |
| 1 | Activation and reset: single-use, expiring, hashed tokens, no account enumeration | `credentials.test.js`, `security/concurrency.test.js` |
| 1 | A disabled account loses access at once | `rbac.test.js`, `security/businessRules.test.js` |
| 2 | Deny by default, central permission table, typo = startup crash | `rbac.test.js` |
| 2 | Every route refuses visitors (401) and every wrong role (403) | `routeSecurity.test.js` (discovers ALL routes by itself) |
| 2 | Ownership: another user's resource answers 404, identical to "does not exist" | `security/idor.test.js` |
| 3 | Strict validation, unknown fields refused (mass assignment) | `security/forgedInput.test.js` |
| 3 | NoSQL injection: operators in body, query string, repeated parameters | `securityHeaders.test.js`, `security/forgedInput.test.js` |
| 3 | Search text is never a database pattern | `catalogue.test.js`, `auditEvents.test.js`, `adminAccounts.test.js` |
| 3 | Malformed identifiers refused on every route that has one | `security/forgedInput.test.js` |
| 4 | Real file type, PDF structure, no active content, size limit | `security/uploadAttacks.test.js`, `upload.test.js` |
| 4 | Random names, private storage, never served statically, integrity check | `security/uploadAttacks.test.js`, `securityHeaders.test.js` |
| 4 | Downloads as attachment, nosniff, no-store | `security/uploadAttacks.test.js` |
| 5 | Workflow of subjects, applications, assignments, documents, defenses | `security/businessRules.test.js` and the feature tests |
| 5 | Quotas and capacity guaranteed by the database, even under simultaneous requests | `security/concurrency.test.js`, `subjects.test.js`, `applications.test.js`, `defenses.test.js` |
| 6 | Secrets out of Git, no real secret in source | `sourceScan.test.js` |
| 7 | CSRF token and origin check on every state-changing route | `security/forgedInput.test.js` |
| 7 | CSP, HSTS, no-store, nosniff, CORS allowlist | `securityHeaders.test.js` |
| 8 | Audit of logins, denials, decisions, uploads, scheduling; no secret in the log | feature tests, `auditEvents.test.js` |
| 9 | Security tests exist and run | this file |
| 10 | No eval, no Math.random for secrets, no secret in logs, no browser storage | `sourceScan.test.js` |

## Not testable automatically (checked by hand)
- Rate limits (switched off in tests): Day 29, with the real server.
- The `Secure` flag of the cookie and HTTPS: Day 29.
- Database user rights and backups: Day 29.