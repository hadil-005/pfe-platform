// =====================================================
// backend/src/config/db.js
// MongoDB connection (through Mongoose).
// =====================================================

import mongoose from "mongoose";
import { env } from "./env.js";

// ---------- CONFIGURATION ----------
const CONNECTION_TIMEOUT_MS = 5000; // give up after 5 seconds
// -----------------------------------

// SECURITY (NoSQL injection): if an attacker sends {"$ne": null}
// instead of a text value, Mongoose neutralises the "$" operator.
mongoose.set("sanitizeFilter", true);
// Ignore unknown fields in queries instead of using them blindly.
mongoose.set("strictQuery", true);
// In production the collections and indexes are created by "npm run db:indexes", with a
// database account that is allowed to. The running application only reads and writes.
mongoose.set("autoIndex", !env.isProduction);
mongoose.set("autoCreate", !env.isProduction);

export async function connectDatabase() {
  try {
   await mongoose.connect(env.MONGODB_URI, {
  serverSelectionTimeoutMS: CONNECTION_TIMEOUT_MS,
  autoIndex: process.env.NODE_ENV !== "test",
});
    console.log("[DB] Connected to MongoDB");
  } catch (error) {
    // We print only the message, never the connection address (it could contain a password)
    console.error("[DB] Connection failed:", error.message);
    process.exit(1);
  }
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  console.log("[DB] Disconnected from MongoDB");
}