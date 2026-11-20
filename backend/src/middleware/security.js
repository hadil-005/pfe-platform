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
  windowMinutes: 15, // time window
  globalMax: 300,    // max requests per IP per window, whole API
  authMax: 10,       // max requests per IP per window on login & co (used on Day 4)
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
  credentials: true, // allows cookies (needed for login on Day 4)
  methods: ALLOWED_METHODS,
  allowedHeaders: ALLOWED_HEADERS,
});

// 3) Rate limiters
function buildLimiter(max) {
  return rateLimit({
    windowMs: RATE_LIMIT.windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      status: "error",
      message: "Too many requests. Please try again later.",
    },
  });
}

export const globalLimiter = buildLimiter(RATE_LIMIT.globalMax);
export const authLimiter = buildLimiter(RATE_LIMIT.authMax); // strict, for login routes