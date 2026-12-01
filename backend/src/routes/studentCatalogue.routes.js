// =====================================================
// backend/src/routes/studentCatalogue.routes.js
// The catalogue of validated subjects, for students only
// (permission "subject:browse").
// GET /api/student/catalogue          search + filters + pagination
// GET /api/student/catalogue/filters  values for the filter drop-downs
// GET /api/student/catalogue/:id      one subject
// "/filters" is declared BEFORE "/:id", otherwise "filters" would be
// read as an identifier.
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import { catalogueQuerySchema } from "../validators/catalogue.validators.js";
import {
  searchCatalogue, getCatalogueSubject, getCatalogueFilters,
} from "../services/catalogue.service.js";

const router = Router();
const guard = protect("subject:browse");

router.get("/", ...guard, validate(catalogueQuerySchema, "query"), async (req, res) => {
  res.json({ status: "ok", ...(await searchCatalogue(req.valid.query)) });
});

router.get("/filters", ...guard, async (req, res) => {
  res.json({ status: "ok", ...(await getCatalogueFilters()) });
});

router.get("/:id", ...guard, validate(idParamSchema, "params"), async (req, res) => {
  res.json({ status: "ok", subject: await getCatalogueSubject(req.valid.params.id) });
});

export default router;