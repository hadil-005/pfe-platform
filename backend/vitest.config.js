// =====================================================
// backend/vitest.config.js
// Test configuration.
// =====================================================

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.js"],
    fileParallelism: false, // all test files share ONE test database: run them one by one
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});