// =====================================================
// backend/tests/setup.js
// Runs before every test file. Forces a SEPARATE test database so
// that tests can never touch your real development data.
// =====================================================

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/pfe_platform_test";
process.env.SESSION_SECRET ||= "test-secret-test-secret-test-secret-123456";
process.env.CLIENT_ORIGINS ||= "http://localhost:5173";