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