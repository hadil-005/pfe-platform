// =====================================================
// backend/src/app.js
// Builds the Express application: middleware + routes.
// It does NOT start the server (that is server.js job).
// =====================================================

import express from "express";
import adminResourcesRoutes from "./routes/adminResources.routes.js";
import teacherSubjectsRoutes from "./routes/teacherSubjects.routes.js";
import adminSubjectsRoutes from "./routes/adminSubjects.routes.js";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import {
  securityHeaders,
  corsPolicy,
  globalLimiter,
} from "./middleware/security.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import studentCatalogueRoutes from "./routes/studentCatalogue.routes.js";
import studentApplicationsRoutes from "./routes/studentApplications.routes.js";
import teacherApplicationsRoutes from "./routes/teacherApplications.routes.js";
import teacherAssignmentsRoutes from "./routes/teacherAssignments.routes.js"
import studentAssignmentRoutes from "./routes/studentAssignment.routes.js";
import adminAssignmentsRoutes from "./routes/adminAssignments.routes.js";
import studentDossierRoutes from "./routes/studentDossier.routes.js";
import teacherDossiersRoutes from "./routes/teacherDossiers.routes.js";
import documentsRoutes from "./routes/documents.routes.js";
import adminDocumentsRoutes from "./routes/adminDocuments.routes.js";
import notificationsRoutes from "./routes/notifications.routes.js";
import adminDossiersRoutes from "./routes/adminDossiers.routes.js";
import adminDefensesRoutes from "./routes/adminDefenses.routes.js";
import studentDefenseRoutes from "./routes/studentDefense.routes.js";
import teacherDefensesRoutes from "./routes/teacherDefenses.routes.js";
import defenseReportRoutes from "./routes/defenseReport.routes.js";
import adminArchiveRoutes from "./routes/adminArchive.routes.js";
import adminDashboardRoutes from "./routes/adminDashboard.routes.js";
import { hardeningHeaders } from "./middleware/hardening.js";
import adminAuditRoutes from "./routes/adminAudit.routes.js";
// ---------- CONFIGURATION ----------
const APP_NAME = "PFE Platform API";
const BODY_SIZE_LIMIT = "100kb"; // refuse huge JSON bodies
// -----------------------------------

const app = express();

app.disable("x-powered-by"); // do not reveal the technology used

// Behind a reverse proxy in production (Day 29), we need this
// so rate limiting sees the real visitor IP.
if (env.isProduction) {
  app.set("trust proxy", 1);
}

// ORDER MATTERS: security first, then body reading, then routes
app.use(securityHeaders);
app.use(hardeningHeaders);
app.use(corsPolicy);
app.use(globalLimiter);
app.use(express.json({ limit: BODY_SIZE_LIMIT }));
app.use(express.urlencoded({ extended: false, limit: BODY_SIZE_LIMIT }));
app.use(cookieParser());

// API answers contain private data: browsers and proxies must never cache them
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// ---------- ROUTES ----------
app.get("/api/health", (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? "ok" : "degraded",
    app: APP_NAME,
    database: databaseReady ? "connected" : "disconnected",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/teacher/subjects", teacherSubjectsRoutes);
app.use("/api/admin/subjects", adminSubjectsRoutes);
app.use("/api/student/catalogue", studentCatalogueRoutes);
app.use("/api/student/applications", studentApplicationsRoutes);
app.use("/api/teacher/applications", teacherApplicationsRoutes);
app.use("/api/student/assignment", studentAssignmentRoutes);
app.use("/api/teacher/assignments", teacherAssignmentsRoutes);
app.use("/api/admin/assignments", adminAssignmentsRoutes);
app.use("/api/student/dossier", studentDossierRoutes);
app.use("/api/teacher/dossiers", teacherDossiersRoutes);
app.use("/api/documents", documentsRoutes);
app.use("/api/admin/documents", adminDocumentsRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/admin/dossiers", adminDossiersRoutes);
app.use("/api/admin", adminResourcesRoutes);
app.use("/api/admin/defenses", adminDefensesRoutes);
app.use("/api/student/defense", studentDefenseRoutes);
app.use("/api/teacher/defenses", teacherDefensesRoutes);
app.use("/api/defenses", defenseReportRoutes);
app.use("/api/admin/archive", adminArchiveRoutes);
app.use("/api/admin/dashboard", adminDashboardRoutes);
app.use("/api/admin/audit", adminAuditRoutes);


// ---------- ERRORS (must stay LAST) ----------
app.use(notFoundHandler);
app.use(errorHandler);



export default app;