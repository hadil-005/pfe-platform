# Security checklist (completed during Days 26 to 29)

## 1. Headers (done on Day 26, tested by backend/tests/securityHeaders.test.js)
- API: CSP `default-src 'none'`, HSTS, nosniff, no framing, `Cache-Control: no-store`.
- Application (React): the policy is `SPA_CSP` in `backend/src/middleware/hardening.js`.
  It must be sent by whatever serves the files in production (Day 29). With nginx:

      add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" always;
      add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
      add_header X-Content-Type-Options "nosniff" always;
      add_header Referrer-Policy "no-referrer" always;

## 2. Session cookie (check by hand in the browser, see Day 26 test C)
- HttpOnly: yes. SameSite: Strict or Lax. Path: /. No Domain attribute.
- Secure: must be set in PRODUCTION (check again on Day 29, over HTTPS).
- `document.cookie` in the browser console must NOT show the session cookie.

## 3. Dependencies (run before every push to production)
- `cd backend` then `npm audit --omit=dev`; same in `frontend`.
- Fix with `npm audit fix` (never `--force` without reading what it changes).

## 4. Rate limits and proxy (Day 29)
- Find the global limit (`globalMax`): enough for normal use (the notification
  bell polls every 3 minutes), low enough to stop abuse.
- Behind a reverse proxy, Express must trust it (`trust proxy`), or every user
  shares the proxy's address and the global limit blocks everybody.

## 5. Secrets
- `.env` is never committed: `git ls-files | findstr ".env"` must print nothing
  except `.env.example`.
- Production secrets are different from development ones.

## 6. Database (Day 29)
- A dedicated database user with the minimum rights, no update or delete on `auditlogs`.
- MongoDB not reachable from the internet.

## 7. Logs
- Never log passwords, tokens, cookies, request bodies (checked by sourceScan.test.js).
- The audit log page (Administration > Journal d'audit) hides any field named like a secret.