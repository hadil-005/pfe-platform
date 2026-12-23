// =====================================================
// backend/src/scripts/syncIndexes.js
// npm run db:indexes
// Creates the collections and the indexes, and removes the indexes that no
// model declares any more. Run it (with the administrator database account)
// before the first start, and after every update that changes a model.
// =====================================================

import mongoose from "mongoose";
import { env } from "../config/env.js";
import "../models/index.js";

try {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
} catch (error) {
  console.error(`[INDEXES] Cannot connect to the database: ${error.message}`);
  process.exit(1);
}

for (const name of mongoose.modelNames().sort()) {
  const model = mongoose.model(name);
  try {
    await model.createCollection();
  } catch (error) {
    if (error.codeName !== "NamespaceExists") throw error;
  }
  const removed = await model.syncIndexes();
  console.log(`[INDEXES] ${model.collection.collectionName}: ok${removed.length ? `, ${removed.length} old index(es) removed` : ""}`);
}

await mongoose.disconnect();
console.log("[INDEXES] Done.");