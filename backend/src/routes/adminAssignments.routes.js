// =====================================================
// backend/src/routes/adminAssignments.routes.js
// The administrator's view of assignments (all routes are admin-only).
// GET /api/admin/assignments              students: status, filters, search
// GET /api/admin/assignments/subjects     published subjects: supervisor, students, flags
// GET /api/admin/assignments/consistency  consistency check (audited)
// GET /api/admin/assignments/export       Excel or PDF of the statement
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import {
  reportQuerySchema, exportQuerySchema, subjectsOverviewQuerySchema,
} from "../validators/adminAssignment.validators.js";
import {
  getAssignmentReport, getSubjectsOverview, buildReportRows,
} from "../services/assignmentReport.service.js";
import { checkConsistency } from "../services/consistency.service.js";
import {
  buildExcel, buildPdf, describeFilters, EXPORT_MAX_ROWS,
} from "../services/assignmentExport.service.js";
import { RULES } from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";

// ---------- CONFIGURATION ----------
const FILES = {
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", build: buildExcel },
  pdf: { mime: "application/pdf", build: buildPdf },
};
// -----------------------------------

const router = Router();

router.get("/", ...protect("assignment:read-all"), validate(reportQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await getAssignmentReport(req.valid.query)) });
});

router.get(
  "/subjects", ...protect("assignment:read-all"), validate(subjectsOverviewQuerySchema, "query"),
  async (req, res) => {
    res.json({ status: "ok", ...(await getSubjectsOverview(req.valid.query)) });
  }
);

router.get("/consistency", ...protect("assignment:read-all"), async (req, res) => {
  const report = await checkConsistency();
  await logAudit({
    req, actor: req.user, action: "assignment.consistency_check", outcome: "success",
    details: { ...report.summary },
  });
  res.json({ status: "ok", ...report });
});

router.get("/export", ...protect("assignment:export"), validate(exportQuerySchema, "query"), async (req, res) => {
  const { format, ...filters } = req.valid.query;

  const { rows, summary } = await buildReportRows(filters);
  if (rows.length > EXPORT_MAX_ROWS) {
    throw new AppError("Too many rows to export. Refine the filters.", 400);
  }

  const generatedAt = new Date();
  const file = await FILES[format].build({
    rows, summary, filtersText: await describeFilters(filters), generatedAt,
  });

  await logAudit({
    req, actor: req.user, action: "assignment.export", outcome: "success",
    details: { format, rows: rows.length },
  });

  // The file name is chosen by the server, never by the request
  res.set({
    "Content-Type": FILES[format].mime,
    "Content-Disposition": `attachment; filename="etat-des-affectations-${RULES.CURRENT_ACADEMIC_YEAR}.${format}"`,
    "Cache-Control": "no-store",
  });
  res.send(file);
});

export default router;