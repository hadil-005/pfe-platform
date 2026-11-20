// =====================================================
// backend/src/middleware/validate.js
// Validates req.body against a Zod schema.
// Handlers must read the CLEAN data from req.valid.body,
// never from req.body (which is untrusted).
// Unknown fields are rejected by the schemas (anti mass-assignment).
// =====================================================

export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      }));
      return res.status(400).json({ status: "error", message: "Invalid input.", errors });
    }

    req.valid = { ...(req.valid || {}), body: result.data };
    next();
  };
}