// =====================================================
// backend/src/middleware/validate.js
// Validates a part of the request ("body", "params" or "query")
// against a Zod schema. Handlers must read the CLEAN data from
// req.valid.body / req.valid.params / req.valid.query, never from
// req.body (untrusted). Schemas reject unknown fields.
// =====================================================

export function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || source,
        message: issue.message,
      }));
      return res.status(400).json({ status: "error", message: "Invalid input.", errors });
    }

    req.valid = { ...(req.valid || {}), [source]: result.data };
    next();
  };
}