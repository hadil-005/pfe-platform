// =====================================================
// backend/src/middleware/hardening.js
// Extra security headers, added on top of helmet.
//  - On the API (/api/*): answers are JSON or downloaded files, never web
//    pages, so nothing may load, run, or frame them, and nothing may be
//    cached (the data is private).
//  - Everywhere: no sniffing, no framing, no referrer, no sensors.
// SPA_CSP is the policy for the React application. Whatever serves the
// application in production (Day 29) must send it.
// =====================================================

// ---------- CONFIGURATION ----------
const HSTS = "max-age=31536000; includeSubDomains"; // 1 year, browsers ignore it over plain HTTP

const PERMISSIONS_POLICY = [
  "accelerometer=()", "camera=()", "geolocation=()", "gyroscope=()",
  "magnetometer=()", "microphone=()", "payment=()", "usb=()",
].join(", ");

const API_CSP = [
  "default-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

// The React application: only our own scripts and styles. "style-src-attr"
// allows the style="" attributes React sets (the widths of the dashboard bars).
// If you load fonts or scripts from another site, add its address here.
export const SPA_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");
// -----------------------------------

export function hardeningHeaders(req, res, next) {
  res.setHeader("Strict-Transport-Security", HSTS);
  res.setHeader("Permissions-Policy", PERMISSIONS_POLICY);
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");

  if (req.path.startsWith("/api")) {
    res.setHeader("Content-Security-Policy", API_CSP);
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    res.setHeader("Cache-Control", "no-store"); // a route may still set a stricter one
    res.setHeader("Pragma", "no-cache");
  }
  next();
}