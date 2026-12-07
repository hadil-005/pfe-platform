// =====================================================
// backend/src/routes/adminDocuments.routes.js
// DELETE /api/admin/documents/:id   { "comment": "reason" }
// An administrator removes a document and all its versions.
// =====================================================

import { Router } from "express";
import { protect } from "../middleware/rbac.js";
import { validate } from "../middleware/validate.js";
import { idParamSchema } from "../validators/common.js";
import { deleteDocumentBodySchema } from "../validators/document.validators.js";
import { deleteDocument } from "../services/documentUpload.service.js";

const router = Router();

router.delete(
  "/:id",
  ...protect("document:delete"),
  validate(idParamSchema, "params"),
  validate(deleteDocumentBodySchema),
  async (req, res) => {
    await deleteDocument({
      admin: req.user, documentId: req.valid.params.id, comment: req.valid.body.comment, req,
    });
    res.json({ status: "ok" });
  }
);

export default router;