// =====================================================
// frontend/src/api/client.js
// The ONLY place where the frontend talks to the backend.
// - Cookies are sent automatically (credentials).
// - The CSRF token is kept in MEMORY only (never in localStorage:
//   a script injected in the page could steal it there).
// - Errors are turned into ApiError. NEVER display error.message
//   directly: use toFrenchMessage() from errorMessages.js.
// =====================================================

// ---------- CONFIGURATION ----------
const API_BASE = "/api"; // forwarded to the backend by the Vite proxy (and by the web server in production)
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]); // they do not change data
// -----------------------------------

let csrfToken = null;
let unauthorizedHandler = null;

// Called after login / session restore with the token the server returned
export function setCsrfToken(token) {
  csrfToken = token;
}

// The AuthProvider registers a function here: it is called when the server
// answers 401 (session expired or ended) so the app can go back to the login page.
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(message, status, fieldErrors = [], details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;           // HTTP status (0 = server unreachable)
    this.fieldErrors = fieldErrors; // validation errors per field, if any
    this.details = details;         // structured details from the server (e.g. scheduling conflicts)
  }
}

// body     : data sent as JSON
// formData : a FormData sent as is (file uploads). The browser sets the
//            Content-Type itself, with the right boundary.
// silent401: true = a 401 answer is expected (login, session check), do not trigger the handler
export async function apiRequest(
  path,
  { method = "GET", body, formData, signal, silent401 = false } = {}
) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (!SAFE_METHODS.has(method) && csrfToken) headers["X-CSRF-Token"] = csrfToken;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: "same-origin",
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error; // request cancelled on purpose (page left)
    throw new ApiError("Network error", 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // empty or non-JSON answer: data stays null
  }

  if (!response.ok) {
    if (response.status === 401 && !silent401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(data?.message || "Request failed", response.status, data?.errors, data?.details);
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

// Sends ONE file (multipart form, field "file")
export function apiUpload(path, file, options = {}) {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest(path, { ...options, method: "POST", formData });
}

// Downloads a file (Excel, PDF...). Returns a Blob.
// The name of the saved file is chosen by the application, never by the server.
export async function apiDownload(path) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "GET",
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("Network error", 0);
  }

  if (!response.ok) {
    let data = null;
    try {
      data = await response.json();
    } catch {
      // not JSON: data stays null
    }
    if (response.status === 401 && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(data?.message || "Request failed", response.status, data?.errors, data?.details);
  }
  return response.blob();
}