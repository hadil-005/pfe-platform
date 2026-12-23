// =====================================================
// backend/src/config/productionCheck.js
// Decides whether a PRODUCTION configuration is acceptable.
//  - errors   : the server refuses to start
//  - warnings : printed at every start
// In REHEARSAL mode (a local test of the production setup) the checks that
// cannot hold on a laptop (https, a real domain, encrypted mail) become warnings.
// =====================================================

// ---------- CONFIGURATION ----------
const MIN_PRODUCTION_SECRET_LENGTH = 48;
const PLACEHOLDER_PATTERN = /change|example|placeholder|dev|test|secret|password|todo/i;
const ADMIN_DATABASE_USERS = ["root", "admin", "pfe_admin"];
const MAX_REASONABLE_UPLOAD_MB = 50;
// -----------------------------------

export function findProductionProblems(config) {
  const errors = [];
  const warnings = [];
  const rehearsal = Boolean(config.REHEARSAL);
  const soft = (message) => (rehearsal ? warnings : errors).push(message);

  if (rehearsal) {
    warnings.push("REHEARSAL mode is on: this is a local test, never a real server.");
  }

  // Session secret
  if (config.SESSION_SECRET.length < MIN_PRODUCTION_SECRET_LENGTH) {
    errors.push(`SESSION_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters (generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))").`);
  }
  if (PLACEHOLDER_PATTERN.test(config.SESSION_SECRET)) {
    errors.push("SESSION_SECRET looks like a placeholder or a dictionary word: use a random value.");
  }

  // Public addresses
  for (const origin of config.CLIENT_ORIGINS) {
    if (origin.includes("*")) errors.push(`CLIENT_ORIGINS must not contain a wildcard (${origin}).`);
    if (!origin.startsWith("https://")) soft(`CLIENT_ORIGINS must use https:// (${origin}).`);
    if (/localhost|127\.0\.0\.1|\[::1\]/.test(origin)) soft(`CLIENT_ORIGINS must not point to this machine (${origin}).`);
  }

  // Database: authenticated, and NOT with an administrator account
  const databaseUser = /^mongodb(?:\+srv)?:\/\/([^:@/]+)(?::[^@]*)?@/.exec(config.MONGODB_URI)?.[1];
  if (!databaseUser) {
    errors.push("MONGODB_URI has no user name and password: the database must require authentication.");
  } else if (ADMIN_DATABASE_USERS.includes(decodeURIComponent(databaseUser).toLowerCase())) {
    errors.push(`MONGODB_URI uses the administrator account "${databaseUser}": the application must use its own restricted account.`);
  }

  // E-mail
  if (!config.SMTP_HOST) errors.push("SMTP_HOST is missing: activation and password-reset e-mails could not be sent.");
  if (!config.MAIL_FROM) errors.push("MAIL_FROM is missing.");
  if (config.SMTP_HOST && !config.SMTP_SECURE && !config.SMTP_REQUIRE_TLS) {
    soft("E-mails would be sent without encryption: set SMTP_REQUIRE_TLS=true (or SMTP_SECURE=true on port 465).");
  }

  // Warnings
  if (!config.CLAMAV_HOST) warnings.push("CLAMAV_HOST is empty: uploaded files are NOT scanned for viruses.");
  if (config.MAX_UPLOAD_MB > MAX_REASONABLE_UPLOAD_MB) {
    warnings.push(`MAX_UPLOAD_MB is ${config.MAX_UPLOAD_MB}: a PFE document rarely needs more than ${MAX_REASONABLE_UPLOAD_MB} MB.`);
  }

  return { errors, warnings };
}