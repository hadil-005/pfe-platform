// =====================================================
// frontend/src/utils/auditFilters.js
// Reads the audit filters from the ADDRESS and writes them back.
// The address can be edited by anyone: every value is whitelisted or clamped.
// =====================================================

import { SEARCH_MAX_LENGTH } from "../config/audit.js";

const ACTION = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PAGE = 100000;

export function readAuditFilters(searchParams) {
  const get = (key) => searchParams.get(key) ?? "";
  const page = Number.parseInt(get("page") || "1", 10);
  return {
    q: get("q").trim().slice(0, SEARCH_MAX_LENGTH),
    action: get("action").length <= 60 && ACTION.test(get("action")) ? get("action") : "",
    outcome: ["success", "failure"].includes(get("outcome")) ? get("outcome") : "",
    from: DAY.test(get("from")) ? get("from") : "",
    to: DAY.test(get("to")) ? get("to") : "",
    page: Number.isInteger(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1,
  };
}

export function writeAuditFilters(filters) {
  const result = new URLSearchParams();
  for (const key of ["q", "action", "outcome", "from", "to"]) {
    if (filters[key]) result.set(key, filters[key]);
  }
  if (filters.page > 1) result.set("page", String(filters.page));
  return result;
}

export const hasAuditFilters = (filters) =>
  Boolean(filters.q || filters.action || filters.outcome || filters.from || filters.to);