// =====================================================
// backend/src/server.js
// Starts the application: checks the configuration, connects to the
// database, listens, and stops cleanly when asked to.
// =====================================================

import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { findProductionProblems } from "./config/productionCheck.js";
import { findMissingIndexes } from "./utils/indexCheck.js";

// ---------- CONFIGURATION ----------
const SHUTDOWN_TIMEOUT_MS = 10_000;
// Longer than the idle time of the reverse proxy, otherwise the proxy sometimes
// reuses a connection that Node just closed and the visitor gets a random 502.
const KEEP_ALIVE_MS = 65_000;
// -----------------------------------

function checkProductionSettings() {
  if (!env.isProduction) return;
  const { errors, warnings } = findProductionProblems(env);
  for (const warning of warnings) console.warn(`[CONFIG WARNING] ${warning}`);
  if (errors.length > 0) {
    for (const error of errors) console.error(`[CONFIG ERROR] ${error}`);
    console.error("[CONFIG ERROR] Refusing to start with an unsafe production configuration.");
    process.exit(1);
  }
}

async function checkIndexes() {
  if (!env.isProduction) return; // in development Mongoose creates the indexes itself
  const missing = await findMissingIndexes();
  if (missing.length === 0) return;
  console.error("[DB] These indexes are missing, so some rules would not be enforced:");
  for (const index of missing) console.error(`[DB]   ${index}`);
  console.error("[DB] Create them with:  docker compose --profile tools run --rm migrate");
  process.exit(1);
}

async function start() {
  checkProductionSettings();
  await connectDatabase();
  await checkIndexes();

  const server = app.listen(env.PORT, () => {
    console.log(`[SERVER] Listening on port ${env.PORT} (${env.isProduction ? "production" : "development"})`);
  });
  server.keepAliveTimeout = KEEP_ALIVE_MS;
  server.headersTimeout = KEEP_ALIVE_MS + 1000;

  let stopping = false;
  async function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    console.log(`[SERVER] ${signal} received, stopping...`);
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref(); // never hang
    server.close(async () => {
      await disconnectDatabase().catch(() => {});
      process.exit(0);
    });
  }
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

process.on("unhandledRejection", (reason) => {
  console.error("[SERVER] Unhandled rejection:", reason instanceof Error ? reason.message : reason);
});

start().catch((error) => {
  console.error("[SERVER] Could not start:", error.message);
  process.exit(1);
});