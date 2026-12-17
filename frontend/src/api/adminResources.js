// =====================================================
// frontend/src/api/adminResources.js
// Calls to rooms, time slots and jury eligibility.
// =====================================================

import { api } from "./client.js";

const encode = (value) => encodeURIComponent(value);

export const listRooms = (signal) => api.get("/admin/rooms", { signal });
export const createRoom = (data) => api.post("/admin/rooms", data);
export const updateRoom = (id, data) => api.patch(`/admin/rooms/${encode(id)}`, data);
export const deleteRoom = (id) => api.delete(`/admin/rooms/${encode(id)}`);

export const listTimeSlots = (signal) => api.get("/admin/time-slots", { signal });
export const createTimeSlot = (data) => api.post("/admin/time-slots", data);
export const updateTimeSlot = (id, data) => api.patch(`/admin/time-slots/${encode(id)}`, data);
export const deleteTimeSlot = (id) => api.delete(`/admin/time-slots/${encode(id)}`);

export const listJuryTeachers = (signal) => api.get("/admin/jury-teachers", { signal });
export const updateJuryEligibility = (id, data) => api.patch(`/admin/jury-teachers/${encode(id)}`, data);