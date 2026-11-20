// =====================================================
// backend/src/utils/password.js
// The ONLY place where passwords are hashed or verified.
// Algorithm: Argon2id (required by the security file).
// =====================================================

import argon2 from "argon2";

// ---------- CONFIGURATION ----------
// These values follow the OWASP minimum recommendation for Argon2id.
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456, // memory used per hash, in KiB (about 19 MB)
  timeCost: 2,       // number of passes
  parallelism: 1,
};
// -----------------------------------

export async function hashPassword(plainPassword) {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(storedHash, plainPassword) {
  try {
    return await argon2.verify(storedHash, plainPassword);
  } catch {
    return false; // corrupted hash or any error means "wrong password"
  }
}