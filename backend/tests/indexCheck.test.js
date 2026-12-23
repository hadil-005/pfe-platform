// =====================================================
// backend/tests/indexCheck.test.js
// The start-up guard that detects a missing database index.
// =====================================================

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { User } from "../src/models/index.js";
import { findMissingIndexes } from "../src/utils/indexCheck.js";

beforeAll(async () => {
  await connectDatabase();
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
});
afterAll(async () => { await disconnectDatabase(); });

describe("Missing index detection", () => {
  it("reports nothing when every declared index exists", async () => {
    expect(await findMissingIndexes()).toEqual([]);
  });

  it("names an index that was dropped, and finds it again once recreated", async () => {
    await User.collection.dropIndex("email_1");
    try {
      const missing = await findMissingIndexes();
      expect(missing.some((entry) => entry.startsWith("users") && entry.includes('"email":1'))).toBe(true);
    } finally {
      await User.syncIndexes();
    }
    expect(await findMissingIndexes()).toEqual([]);
  });
});