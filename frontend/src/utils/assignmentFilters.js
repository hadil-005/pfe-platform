// =====================================================
// frontend/src/utils/assignmentFilters.js
// Reads the filters of the assignment pages from the ADDRESS and writes them
// back. The address can be edited by anyone: every value is whitelisted or
// clamped here before it is sent to the API.
// =====================================================

import { SEARCH_MAX_LENGTH } from "../config/assignments.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const STATUSES = ["assigned", "pending", "unassigned"];
const FLAGS = ["no_applications", "no_assignment", "full"];
const MAX_PAGE = 100000;

const clamp = (value, max) => (value ?? "").trim().slice(0, max);
const readTeacher = (searchParams) => {
  const value = searchParams.get("teacher") ?? "";
  return OBJECT_ID.test(value) ? value : "";
};
const readPage = (searchParams) => {
  const page = Number.parseInt(searchParams.get("page") ?? "1", 10);
  return Number.isInteger(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1;
};

// ----- Students view (the default view: no "view" in the address) -----
export function readStudentFilters(searchParams) {
  const status = searchParams.get("status") ?? "";
  return {
    q: clamp(searchParams.get("q"), SEARCH_MAX_LENGTH),
    formation: clamp(searchParams.get("formation"), 120),
    specialty: clamp(searchParams.get("specialty"), 120),
    group: clamp(searchParams.get("group"), 30),
    teacher: readTeacher(searchParams),
    status: STATUSES.includes(status) ? status : "",
    page: readPage(searchParams),
  };
}

export function writeStudentFilters(filters) {
  const result = new URLSearchParams();
  for (const key of ["q", "formation", "specialty", "group", "teacher", "status"]) {
    if (filters[key]) result.set(key, filters[key]);
  }
  if (filters.page > 1) result.set("page", String(filters.page));
  return result;
}

export const hasStudentFilters = (filters) =>
  Boolean(filters.q || filters.formation || filters.specialty || filters.group || filters.teacher || filters.status);

// ----- Subjects view (view=subjects) -----
export function readSubjectFilters(searchParams) {
  const flag = searchParams.get("flag") ?? "";
  return {
    q: clamp(searchParams.get("q"), SEARCH_MAX_LENGTH),
    teacher: readTeacher(searchParams),
    flag: FLAGS.includes(flag) ? flag : "",
    page: readPage(searchParams),
  };
}

export function writeSubjectFilters(filters) {
  const result = new URLSearchParams({ view: "subjects" });
  for (const key of ["q", "teacher", "flag"]) {
    if (filters[key]) result.set(key, filters[key]);
  }
  if (filters.page > 1) result.set("page", String(filters.page));
  return result;
}

export const hasSubjectFilters = (filters) => Boolean(filters.q || filters.teacher || filters.flag);