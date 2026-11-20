// =====================================================
// backend/src/middleware/rbac.js
// protect("permission") = logged in + CSRF token + role allowed.
// Usage in a route:   router.get("/x", ...protect("account:list"), handler)
// =====================================================

import { PERMISSIONS, hasPermission } from "../config/permissions.js";
import { requireAuth, csrfProtection } from "./auth.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";

export function requirePermission(permission) {
  // A typo in a permission name must crash at startup, never silently open a route
  if (!Object.hasOwn(PERMISSIONS, permission)) {
    throw new Error(`Unknown permission "${permission}". Add it to config/permissions.js.`);
  }

  return async (req, res, next) => {
    if (hasPermission(req.user.role, permission)) return next();

    await logAudit({
      req,
      actor: req.user,
      action: "access.denied",
      outcome: "failure",
      details: { permission, method: req.method, path: req.originalUrl.split("?")[0] },
    });
    return next(new AppError("You do not have permission to perform this action.", 403));
  };
}

export function protect(permission) {
  return [requireAuth, csrfProtection, requirePermission(permission)];
}