// =====================================================
// frontend/src/utils/accountFilters.js
// Reads the account filters from the ADDRESS and writes them back.
// The address can be edited by anyone: every value is whitelisted or clamped.
// =====================================================

import { ACCOUNT_TABS, ROLE_FILTER_OPTIONS, SEARCH_MAX_LENGTH } from "../config/accounts.js";

const STATUSES = ACCOUNT_TABS.map((tab) => tab.key).filter(Boolean);
const ROLES = ROLE_FILTER_OPTIONS.map((option) => option.value).filter(Boolean);
const MAX_PAGE = 100000;

export function readAccountFilters(searchParams) {
  const get = (key) => searchParams.get(key) ?? "";
  const page = Number.parseInt(get("page") || "1", 10);
  return {
    q: get("q").trim().slice(0, SEARCH_MAX_LENGTH),
    role: ROLES.includes(get("role")) ? get("role") : "",
    status: STATUSES.includes(get("status")) ? get("status") : "",
    page: Number.isInteger(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1,
  };
}

export function writeAccountFilters(filters) {
  const result = new URLSearchParams();
  for (const key of ["q", "role", "status"]) {
    if (filters[key]) result.set(key, filters[key]);
  }
  if (filters.page > 1) result.set("page", String(filters.page));
  return result;
}

export const hasAccountFilters = (filters) => Boolean(filters.q || filters.role || filters.status);