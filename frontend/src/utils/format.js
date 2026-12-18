// =====================================================
// frontend/src/utils/format.js
// Dates in French.
// =====================================================

const DATE_TIME = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const DATE_ONLY = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

function toDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value) {
  const date = toDate(value);
  return date ? DATE_TIME.format(date) : "";
}

export function formatDate(value) {
  const date = toDate(value);
  return date ? DATE_ONLY.format(date) : "";
}

// 1234567 -> "1,2 Mo"
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}
const DAY_FULL = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" });
const DAY_MEDIUM = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" });

// "2027-06-15" -> "mardi 15 juin 2027" (or "15 juin 2027" with full: false)
export function formatDayText(text, { full = true } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text ?? "")) return "";
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return (full ? DAY_FULL : DAY_MEDIUM).format(date);
}