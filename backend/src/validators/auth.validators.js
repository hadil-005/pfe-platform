// =====================================================
// backend/src/validators/auth.validators.js
// Exact shape of the data accepted by the authentication routes.
// strictObject = any extra field (like "role": "admin") is REFUSED.
// z.string() = an object such as {"$ne": null} is REFUSED (NoSQL injection).
// =====================================================

import { z } from "zod";
import { EMAIL_REGEX } from "../config/constants.js";
import { AUTH_CONFIG } from "../config/auth.js";

// ---------- CONFIGURATION ----------
// Passwords refused even if they are long enough (add more if you wish)
const COMMON_PASSWORDS = new Set([
  "password123", "password1234", "1234567890", "12345678910", "0123456789",
  "azerty12345", "azertyuiop", "qwertyuiop", "motdepasse1", "motdepasse123",
  "azerty123456", "iloveyou123",
]);
// -----------------------------------

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, "Email too long.")
  .regex(EMAIL_REGEX, "Invalid email.");

// Random tokens are base64url text: letters, digits, "-" and "_"
const tokenField = z
  .string()
  .min(20, "Invalid token.")
  .max(100, "Invalid token.")
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid token.");

// Rules for a NEW password (login accepts any existing password)
export const newPasswordField = z
  .string()
  .min(AUTH_CONFIG.MIN_PASSWORD_LENGTH, `Password must have at least ${AUTH_CONFIG.MIN_PASSWORD_LENGTH} characters.`)
  .max(AUTH_CONFIG.MAX_PASSWORD_LENGTH, "Password too long.")
  .refine((password) => !COMMON_PASSWORDS.has(password.toLowerCase()), "This password is too common.");

export const loginSchema = z.strictObject({
  email: emailField,
  password: z.string().min(1, "Password is required.").max(AUTH_CONFIG.MAX_PASSWORD_LENGTH, "Password too long."),
});

export const emailOnlySchema = z.strictObject({ email: emailField });

export const tokenAndPasswordSchema = z.strictObject({
  token: tokenField,
  password: newPasswordField,
});