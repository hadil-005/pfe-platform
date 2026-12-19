// =====================================================
// frontend/src/api/dashboard.js
// =====================================================

import { api } from "./client.js";

export const getAdminDashboard = (signal) => api.get("/admin/dashboard", { signal });