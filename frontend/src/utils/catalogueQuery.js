// =====================================================
// frontend/src/utils/catalogueQuery.js
// Reads the catalogue filters from the ADDRESS of the page and writes
// them back. The address can be edited by anyone: every value is
// whitelisted or clamped here, before it is ever sent to the API.
// =====================================================

import {
  DEFAULT_SORT, MAX_PAGE, SEARCH_MAX_LENGTH, SORT_OPTIONS, TECHNOLOGY_MAX_LENGTH,
} from "../config/catalogue.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

// URLSearchParams -> clean { q, domain, technology, teacher, sort, page }
export function readCatalogueParams(searchParams) {
  const sort = searchParams.get("sort");
  const teacher = searchParams.get("teacher") ?? "";
  const page = Number.parseInt(searchParams.get("page") ?? "1", 10);

  return {
    q: (searchParams.get("q") ?? "").trim().slice(0, SEARCH_MAX_LENGTH),
    domain: searchParams.get("domain") ?? "",
    technology: (searchParams.get("technology") ?? "").slice(0, TECHNOLOGY_MAX_LENGTH),
    teacher: OBJECT_ID.test(teacher) ? teacher : "",
    sort: SORT_OPTIONS.some((option) => option.value === sort) ? sort : DEFAULT_SORT,
    page: Number.isInteger(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1,
  };
}

export function hasActiveFilters(params) {
  return Boolean(params.q || params.domain || params.technology || params.teacher);
}

// Clean params -> URLSearchParams (empty values and defaults are left out)
export function toSearchParams(params) {
  const result = new URLSearchParams();
  if (params.q) result.set("q", params.q);
  if (params.domain) result.set("domain", params.domain);
  if (params.technology) result.set("technology", params.technology);
  if (params.teacher) result.set("teacher", params.teacher);
  if (params.sort !== DEFAULT_SORT) result.set("sort", params.sort);
  if (params.page > 1) result.set("page", String(params.page));
  return result;
}