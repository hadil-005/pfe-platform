// =====================================================
// frontend/src/api/client.js
// The ONLY place where the frontend talks to the backend.
// - Cookies are sent automatically (credentials).
// - The CSRF token is kept in MEMORY only (never in localStorage:
//   a script injected in the page could steal it there).
// - Errors are turned into ApiError with a message safe to display.
// =====================================================

// ---------- CONFIGURATION ----------
const API_BASE = "/api"; // forwarded to the backend by the Vite proxy (and by the web server in production)
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]); // they do not change data
const NETWORK_ERROR_MESSAGE = "Impossible de joindre le serveur. Vérifiez votre connexion.";
const DEFAULT_ERROR_MESSAGE = "Une erreur est survenue. Veuillez réessayer.";
// -----------------------------------

let csrfToken = null;

// Called after login (Day 7) with the token the server returned
export function setCsrfToken(token) {
  csrfToken = token;
}

export class ApiError extends Error {
  constructor(message, status, fieldErrors = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;         // HTTP status (0 = server unreachable)
    this.fieldErrors = fieldErrors; // validation errors per field, if any
  }
}

export async function apiRequest(path, { method = "GET", body, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (!SAFE_METHODS.has(method) && csrfToken) headers["X-CSRF-Token"] = csrfToken;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: "same-origin",
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch {
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // empty or non-JSON answer: data stays null
  }

  if (!response.ok) {
    throw new ApiError(data?.message || DEFAULT_ERROR_MESSAGE, response.status, data?.errors);
  }
  return data;
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options) => apiRequest(path, { ...options, method: "POST", body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: "PUT", body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => apiRequest(path, { ...options, method: "DELETE" }),
};