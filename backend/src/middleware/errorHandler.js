// =====================================================
// backend/src/middleware/errorHandler.js
// Central error handling. Rule: the user receives a SAFE
// message; the full technical error stays in the server log.
// =====================================================

import { env } from "../config/env.js";

// Called when no route matches the requested address
export function notFoundHandler(req, res) {
  res.status(404).json({ status: "error", message: "Resource not found." });
}

// Called when any error happens anywhere in the app
export function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = "Internal server error.";

  if (err.isOperational) {
    // Errors we raised ourselves with AppError: safe to show
    message = err.message;
  } else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON in the request.";
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large.";
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Invalid data.";
  } else if (err.name === "CastError") {
    console.error("CAST ERROR:", err.path, err.value, err.kind);
    console.error(err.stack);
    statusCode = 400;
    message = "Invalid identifier.";
    message = "Invalid identifier.";
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "This value already exists.";
  }

  // Real bugs: log everything on the server only
  if (statusCode >= 500) {
    console.error("[SERVER ERROR]", err);
  }

  const body = { status: "error", message };
  // Structured details of an error we raised ourselves (e.g. scheduling conflicts)
  if (err.isOperational && err.details !== undefined) body.details = err.details;

  // The error detail is shown ONLY in development, never in production
  if (!env.isProduction && statusCode >= 500) {
    body.debug = err.message;
  }

  res.status(statusCode).json(body);
}