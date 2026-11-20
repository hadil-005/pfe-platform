// =====================================================
// backend/src/config/auth.js
// All authentication settings in one place.
// =====================================================

import { env } from "./env.js";

export const AUTH_CONFIG = Object.freeze({
  // In production the "__Host-" prefix forces the cookie to be Secure and host-only
  COOKIE_NAME: env.isProduction ? "__Host-pfe_sid" : "pfe_sid",

  SESSION_IDLE_MINUTES: 30,           // logged out after 30 min without activity
  SESSION_ABSOLUTE_HOURS: 8,          // logged out after 8 h no matter what
  SESSION_TOUCH_INTERVAL_SECONDS: 60, // "last activity" is refreshed at most once a minute

  MAX_FAILED_LOGINS: 5,               // wrong passwords before the account is locked
  LOCK_MINUTES: 15,                   // lock duration

  MIN_PASSWORD_LENGTH: 10,
  MAX_PASSWORD_LENGTH: 128,           // refuse absurdly long passwords (denial-of-service)

  ACTIVATION_TOKEN_HOURS: 48,         // activation link lifetime
  RESET_TOKEN_MINUTES: 30,            // password-reset link lifetime
  TOKEN_RESEND_COOLDOWN_MINUTES: 2,   // no new link before 2 min (anti email-bombing)
});