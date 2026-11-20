// =====================================================
// backend/src/validators/auth.validators.js
// Exact shape of the data accepted by the authentication routes.
// strictObject = any extra field (like "role": "admin") is REFUSED.
// z.string() = an object such as {"$ne": null} is REFUSED (NoSQL injection).
// =====================================================

import { z } from "zod";
import { EMAIL_REGEX } from "../config/constants.js";
import { AUTH_CONFIG } from "../config/auth.js";

export const loginSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200, "Email too long.")
    .regex(EMAIL_REGEX, "Invalid email."),
  password: z
    .string()
    .min(1, "Password is required.")
    .max(AUTH_CONFIG.MAX_PASSWORD_LENGTH, "Password too long."),
});