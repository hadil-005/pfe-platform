// =====================================================
// frontend/src/utils/dossierFilters.js
// Reads the dossier filters from the ADDRESS and writes them back. The
// address can be edited by anyone: every value is whitelisted or clamped.
// =====================================================

import { MISSING_OPTIONS, SEARCH_MAX_LENGTH } from "../config/adminDossiers.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const STATUSES = ["complete", "incomplete"];
const MISSING_VALUES = MISSING_OPTIONS.map((option) => option.value).filter(Boolean);
const MAX_PAGE = 100000;

export function readDossierFilters(searchParams) {
  const teacher = searchParams.get("teacher") ?? "";
  const status = searchParams.get("status") ?? "";
  const missing = searchParams.get("missing") ?? "";
  const page = Number.parseInt(searchParams.get("page") ?? "1", 10);

  return {
    q: (searchParams.get("q") ?? "").trim().slice(0, SEARCH_MAX_LENGTH),
    teacher: OBJECT_ID.test(teacher) ? teacher : "",
    status: STATUSES.includes(status) ? status : "",
    missing: MISSING_VALUES.includes(missing) ? missing : "",
    page: Number.isInteger(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1,
  };
}

export function writeDossierFilters(filters) {
  const result = new URLSearchParams();
  for (const key of ["q", "teacher", "status", "missing"]) {
    if (filters[key]) result.set(key, filters[key]);
  }
  if (filters.page > 1) result.set("page", String(filters.page));
  return result;
}

export const hasDossierFilters = (filters) =>
  Boolean(filters.q || filters.teacher || filters.status || filters.missing);