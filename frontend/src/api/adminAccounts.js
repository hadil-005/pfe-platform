// =====================================================
// frontend/src/api/adminAccounts.js
// Calls of the accounts management page.
// =====================================================

import { api } from "./client.js";
import { ACCOUNT_PAGE_SIZE } from "../config/accounts.js";

const encode = (value) => encodeURIComponent(value);

export function listAccounts(filters, signal) {
  const params = new URLSearchParams();
  for (const key of ["q", "role", "status"]) {
    if (filters[key]) params.set(key, filters[key]);
  }
  params.set("page", String(filters.page));
  params.set("limit", String(ACCOUNT_PAGE_SIZE));
  return api.get(`/admin/users?${params}`, { signal });
}

export const provisionAccounts = () => api.post("/admin/accounts/provision", {});
export const setAccountStatus = (id, status) => api.patch(`/admin/users/${encode(id)}/status`, { status });
export const sendActivationLink = (id) => api.post(`/admin/users/${encode(id)}/send-activation`, {});
export const sendActivationLinks = () => api.post("/admin/users/send-activation", {});