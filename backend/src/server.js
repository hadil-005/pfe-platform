// =====================================================
// backend/src/server.js
// Entry point: connects to the database, then starts listening.
// =====================================================

import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";

async function start() {
  await connectDatabase(); // no database = no server

  const server = app.listen(env.PORT, () => {
    console.log(`[SERVER] Running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Clean shutdown when you press Ctrl+C
  async function shutdown() {
    console.log("\n[SERVER] Shutting down...");
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// Last safety net: log unexpected errors instead of crashing silently
process.on("unhandledRejection", (reason) => {
  console.error("[UNHANDLED REJECTION]", reason);
});

start();