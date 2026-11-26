// =====================================================
// frontend/src/utils/validation.js
// Quick checks before sending a form (better user experience).
// The backend ALWAYS validates again: these checks are not security.
// =====================================================

// Same rule as the backend (EMAIL_REGEX in backend/src/config/constants.js)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email) {
  return EMAIL_REGEX.test(email) && email.length <= 200;
}