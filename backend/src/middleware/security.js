// =====================================================
// backend/src/middleware/security.js
// Helmet (security headers), CORS (allowed websites),
// rate limiting (anti brute-force).
// =====================================================

import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

// ---------- CONFIGURATION ----------
const RATE_LIMIT = {
  windowMinutes: 15,   // time window
  globalMax: 1000,     // max requests per IP per window, whole API
                       // (high on purpose: many students share the university's IP)
  authMax: 20,         // max FAILED login-type requests per IP per window
  sensitiveMax: 10,    // max "send me a link" requests per IP per window
  uploadMax: 20,       // max file uploads per USER per window
};
const ALLOWED_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const ALLOWED_HEADERS = ["Content-Type", "X-CSRF-Token"];
// -----------------------------------

// 1) Security headers (the Content-Security-Policy will be tuned on Day 26)
export const securityHeaders = helmet({
  hsts: env.isProduction, // HSTS forces HTTPS: only meaningful in production
});

// 2) CORS: only websites in the allowlist may call the API from a browser
export const corsPolicy = cors({
  origin: (origin, callback) => {
    // No "origin" = not a browser (curl, server tools): CORS does not apply
    if (!origin || env.CLIENT_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false); // refuse silently
  },
  credentials: true, // allows cookies
  methods: ALLOWED_METHODS,
  allowedHeaders: ALLOWED_HEADERS,
});

// 3) Rate limiters (switched off in automated tests, which run hundreds of requests)
function buildLimiter(max, extraOptions = {}) {
  return rateLimit({
    windowMs: RATE_LIMIT.windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => env.isTest,
    message: {
      status: "error",
      message: "Too many requests. Please try again later.",
    },
    ...extraOptions,
  });
}

export const globalLimiter = buildLimiter(RATE_LIMIT.globalMax);
// Login-type routes: successful requests are NOT counted (only failures)
export const authLimiter = buildLimiter(RATE_LIMIT.authMax, { skipSuccessfulRequests: true });
// "Send me an email" routes: EVERY request counts (they always answer 200)
export const sensitiveLimiter = buildLimiter(RATE_LIMIT.sensitiveMax);
// File uploads: counted PER USER (the route runs it AFTER the login check), not per IP,
// because many students share the university's IP address.
export const uploadLimiter = buildLimiter(RATE_LIMIT.uploadMax, {
  keyGenerator: (req) => (req.user ? String(req.user._id) : "anonymous"),
});