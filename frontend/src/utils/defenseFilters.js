// =====================================================
// frontend/src/utils/defenseFilters.js
// Reads the planning filters from the ADDRESS and writes them back.
// The address can be edited by anyone: every value is whitelisted or clamped.
// =====================================================

import { DEFENSE_TABS, SEARCH_MAX_LENGTH } from "../config/defenses.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = DEFENSE_TABS.map((tab) => tab.key).filter(Boolean);
const MAX_PAGE = 100000;

export function readDefenseFilters(searchParams) {
  const get = (key) => searchParams.get(key) ?? "";
  const page = Number.parseInt(get("page") || "1", 10);

  return {
    status: STATUSES.includes(get("status")) ? get("status") : "",
    q: get("q").trim().slice(0, SEARCH_MAX_LENGTH),
    room: OBJECT_ID.test(get("room")) ? get("room") : "",
    teacher: OBJECT_ID.test(get("teacher")) ? get("teacher") : "",
    from: DAY.test(get("from")) ? get("from") : "",
    to: DAY.test(get("to")) ? get("to") : "",
    page: Number.isInteger(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1,
  };
}

export function writeDefenseFilters(filters) {
  const result = new URLSearchParams();
  for (const key of ["status", "q", "room", "teacher", "from", "to"]) {
    if (filters[key]) result.set(key, filters[key]);
  }
  if (filters.page > 1) result.set("page", String(filters.page));
  return result;
}

export const hasDefenseFilters = (filters) =>
  Boolean(filters.status || filters.q || filters.room || filters.teacher || filters.from || filters.to);