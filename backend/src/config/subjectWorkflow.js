// =====================================================
// backend/src/config/subjectWorkflow.js
// THE workflow of a subject, defined once.
// Each action says: who may do it, from which status(es), to which status.
// Nothing outside this table can change a subject's status.
//   roles            : who may perform the action
//   from / to        : allowed starting statuses / resulting status
//   requiresComment  : the admin must explain the decision
//   recordsReview    : stores who decided, when, and the comment
//   clearsReview     : removes the previous review (new submission)
//   releasesSlot     : frees the teacher's quota slot (refused subject)
// The teacher actions are used today; the admin actions on Day 10.
// =====================================================

import { ROLES, SUBJECT_STATUS as S } from "./constants.js";

// ---------- CONFIGURATION ----------
export const EDITABLE_STATUSES = [S.DRAFT, S.TO_MODIFY];  // the teacher may edit
export const DELETABLE_STATUSES = [S.DRAFT];              // the teacher may delete
// Drafts belong to the teacher: administrators only see subjects that were submitted
export const ADMIN_VISIBLE_STATUSES = Object.values(S).filter((status) => status !== S.DRAFT);
export const REQUIRE_TECHNOLOGIES_ON_SUBMIT = true;       // at least one technology or tool
// -----------------------------------

export const SUBJECT_TRANSITIONS = Object.freeze({
  submit: {
    from: [S.DRAFT, S.TO_MODIFY], to: S.SUBMITTED,
    roles: [ROLES.TEACHER], clearsReview: true,
  },
  start_review: {
    from: [S.SUBMITTED], to: S.UNDER_REVIEW,
    roles: [ROLES.ADMIN],
  },
  request_changes: {
    from: [S.UNDER_REVIEW], to: S.TO_MODIFY,
    roles: [ROLES.ADMIN], requiresComment: true, recordsReview: true,
  },
  validate: {
    from: [S.UNDER_REVIEW], to: S.VALIDATED,
    roles: [ROLES.ADMIN], recordsReview: true,
  },
  refuse: {
    from: [S.UNDER_REVIEW], to: S.REFUSED,
    roles: [ROLES.ADMIN], requiresComment: true, recordsReview: true, releasesSlot: true,
  },
  close: {
    from: [S.VALIDATED], to: S.CLOSED,
    roles: [ROLES.ADMIN],
  },
});