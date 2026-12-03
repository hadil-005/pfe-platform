// =====================================================
// frontend/src/api/catalogue.js
// Calls to the student catalogue routes.
// =====================================================

import { api } from "./client.js";
import { CATALOGUE_PAGE_SIZE } from "../config/catalogue.js";

const BASE = "/student/catalogue";

export function searchCatalogue({ q, domain, technology, teacher, sort, page }, signal) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (domain) params.set("domain", domain);
  if (technology) params.set("technology", technology);
  if (teacher) params.set("teacher", teacher);
  params.set("sort", sort);
  params.set("page", String(page));
  params.set("limit", String(CATALOGUE_PAGE_SIZE));
  return api.get(`${BASE}?${params}`, { signal });
}

export const getCatalogueFilters = (signal) => api.get(`${BASE}/filters`, { signal });

export const getCatalogueSubject = (id, signal) =>
  api.get(`${BASE}/${encodeURIComponent(id)}`, { signal }); // the id is never trusted
