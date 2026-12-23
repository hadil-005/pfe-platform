// =====================================================
// backend/src/services/adminBootstrap.service.js
// Creates an administrator account from the command line (npm run create-admin).
// There is no web page for this on purpose: nobody can promote himself, and the
// very first administrator cannot be created through the application.
// =====================================================

import { ROLES, USER_STATUS, EMAIL_REGEX } from "../config/constants.js";
import { User } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { hashPassword } from "../utils/password.js";

// ---------- CONFIGURATION ----------
const MIN_LENGTH = 12;
const LONG_PASSPHRASE_LENGTH = 16;   // from this length, no character mix is demanded
const MAX_LENGTH = 128;
const MIN_CHARACTER_CLASSES = 3;
const BANNED_BEGINNINGS = ["password", "motdepasse", "azerty", "qwerty", "admin", "123456", "letmein", "welcome", "pfeplatform"];
const ADMIN_DISPLAY_NAME = "Administrateur";
// -----------------------------------

export function adminPasswordProblems(password, email) {
  const problems = [];
  if (password.length < MIN_LENGTH) problems.push(`The password must have at least ${MIN_LENGTH} characters.`);
  if (password.length > MAX_LENGTH) problems.push(`The password must have at most ${MAX_LENGTH} characters.`);

  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length;
  if (password.length < LONG_PASSPHRASE_LENGTH && classes < MIN_CHARACTER_CLASSES) {
    problems.push(`Use at least ${MIN_CHARACTER_CLASSES} kinds of characters (lower case, upper case, digits, symbols), or a passphrase of ${LONG_PASSPHRASE_LENGTH} characters or more.`);
  }
  const local = email.split("@")[0].toLowerCase();
  if (local.length >= 4 && password.toLowerCase().includes(local)) {
    problems.push("The password must not contain the first part of the e-mail address.");
  }
  const letters = password.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (BANNED_BEGINNINGS.some((word) => letters.startsWith(word))) {
    problems.push("The password begins with a very common word.");
  }
  return problems;
}

export async function createAdminAccount({ email, password }) {
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) throw new AppError("Invalid e-mail address.", 400);

  const problems = adminPasswordProblems(String(password ?? ""), cleanEmail);
  if (problems.length > 0) throw new AppError(problems.join(" "), 400);

  if (await User.exists({ email: cleanEmail })) {
    throw new AppError("An account with this e-mail address already exists.", 409);
  }

  let user;
  try {
    user = await User.create({
      email: cleanEmail,
      passwordHash: await hashPassword(password),
      role: ROLES.ADMIN,
      status: USER_STATUS.ACTIVE,
      displayName: ADMIN_DISPLAY_NAME,
      passwordChangedAt: new Date(),
    });
  } catch (error) {
    if (error.code === 11000) throw new AppError("An account with this e-mail address already exists.", 409);
    throw error;
  }

  await logAudit({
    action: "account.admin_created", outcome: "success",
    resourceType: "user", resourceId: user._id, details: { via: "command line" },
  });
  return { id: String(user._id), email: user.email };
}