// =====================================================
// backend/src/utils/AppError.js
// An error whose message is SAFE to show to the user.
// Example: throw new AppError("Subject not found.", 404);
// Any other error is treated as a bug and hidden from the user.
// "details" (optional) carries structured information for the
// screen, for example the list of scheduling conflicts.
// =====================================================

export class AppError extends Error {
  constructor(message, statusCode = 400, details) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    if (details !== undefined) this.details = details;
  }
}