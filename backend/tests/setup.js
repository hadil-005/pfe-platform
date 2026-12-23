// =====================================================
// backend/tests/setup.js
// Runs before every test file. Forces a SEPARATE test database and a
// TEMPORARY upload folder, so that tests can never touch your real data.
// =====================================================

import os from "node:os";
import path from "node:path";

process.env.NODE_ENV = "test";
//process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/pfe_platform_test";
process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/pfe_platform_test";
process.env.SESSION_SECRET ||= "test-secret-test-secret-test-secret-123456";
process.env.CLIENT_ORIGINS ||= "http://localhost:5173";

// Uploads: temporary folder, 1 MB limit (makes the size test fast), antivirus off
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `pfe-test-uploads-${process.pid}`);
process.env.MAX_UPLOAD_MB = "1";
process.env.CLAMAV_HOST = "";