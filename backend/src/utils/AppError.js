// =====================================================
// backend/src/utils/AppError.js
// An error whose message is SAFE to show to the user.
// Example: throw new AppError("Subject not found.", 404);
// Any other error is treated as a bug and hidden from the user.
// =====================================================

export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // means: message may be shown
  }
}