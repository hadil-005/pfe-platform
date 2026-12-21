// =====================================================
// backend/src/config/permissions.js
// CENTRAL RBAC TABLE: which role may perform which action.
// - Deny by default: a permission that is not listed here is refused.
// - Least privilege: an admin is NOT automatically allowed everything;
//   each permission lists exactly the roles that need it.
// - Some permissions also need an OWNERSHIP check in the route
//   (e.g. a teacher can only manage HIS OWN subjects).
// We will add new permissions here as we build each feature.
// =====================================================

import { ROLES } from "./constants.js";

const { ADMIN, TEACHER, STUDENT } = ROLES;

export const PERMISSIONS = Object.freeze({
  // ----- Administration (Day 5) -----
  "account:provision": [ADMIN],
  "account:list": [ADMIN],
  "account:set-status": [ADMIN],
  "audit:read": [ADMIN],
  "audit:view": [ADMIN], // audit log page

  // ----- Subjects (Days 8-12) -----
  "subject:propose": [TEACHER],        // create, edit, submit OWN subjects
  "subject:review": [ADMIN],           // validate, refuse, request changes
  "subject:list-all": [ADMIN],
  "subject:browse": [STUDENT],         // catalogue of validated subjects

  // ----- Applications and assignments (Days 13-16) -----
  "application:create": [STUDENT],
  "application:read-own": [STUDENT],
  "application:withdraw": [STUDENT],
  "application:review": [TEACHER],     // applications of OWN subjects only
  "assignment:create": [TEACHER],
  "assignment:read-own": [STUDENT],
  "assignment:read-supervised": [TEACHER], // the students a teacher supervises
  "assignment:read-all": [ADMIN],
  "assignment:export": [ADMIN],
  
  // ----- Documents (Days 17-19) -----
  "document:upload-authorization": [TEACHER],
  "document:upload-student": [STUDENT],
  "document:read": [ADMIN, TEACHER, STUDENT], // ownership always checked
  "document:upload-defense-report": [ADMIN, TEACHER], // teacher = jury president only
  "document:delete": [ADMIN],                  // an administrator removes a document (with a reason)
  "dossier:read-own": [STUDENT],               // my own dossier
  "dossier:read-supervised": [TEACHER],        // the dossiers of the students I supervise
  // ----- Dossier tracking and notifications (Day 20) -----
  "dossier:read-all": [ADMIN],
  "dossier:remind": [ADMIN],
  "notification:read-own": [ADMIN, TEACHER, STUDENT], // each user reads only HIS notifications

  // ----- Defenses and dashboard (Days 21-25) -----
  "defense:schedule": [ADMIN],
  "defense:read-own": [STUDENT],        // my own defense
  "defense:read-involved": [TEACHER],   // defenses where I am supervisor or jury member
  "resource:manage": [ADMIN], // rooms, time slots, jury eligibility
  "defense:read": [ADMIN, TEACHER, STUDENT],
  "dashboard:view": [ADMIN],
});

export function hasPermission(role, permission) {
  // Object.hasOwn: refuses names such as "constructor" that exist on every object
  return Object.hasOwn(PERMISSIONS, permission) && PERMISSIONS[permission].includes(role);
}