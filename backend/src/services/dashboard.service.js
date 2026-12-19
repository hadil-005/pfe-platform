// =====================================================
// backend/src/services/dashboard.service.js
// Every indicator of the administrator's dashboard (section 3.9 of the
// specification), computed by the server in one call, plus the list of
// pending administrative actions.
// =====================================================

import mongoose from "mongoose";
import {
  RULES, SUBJECT_STATUS, APPLICATION_STATUS, ASSIGNMENT_STATUS, DEFENSE_STATUS, USER_STATUS,
} from "../config/constants.js";
import { Student, Teacher, Subject, Application, Assignment, Defense, User } from "../models/index.js";
import { listDossiers } from "./adminDossier.service.js";
import { buildReportRows } from "./assignmentReport.service.js";
import { listSchedulableAssignments } from "./defense.service.js";

const YEAR = RULES.CURRENT_ACADEMIC_YEAR;

function todayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

// [{ _id: "validated", count: 3 }] -> { draft: 0, validated: 3, ... }
function toCounts(grouped, keys) {
  const result = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const { _id, count } of grouped) result[_id] = count;
  return result;
}

export async function getDashboard() {
  const [
    studentTotal, teacherTotal, subjectGroups, applicationGroups, studentReport, dossierPage,
    defenseGroups, finishedAssignments, activeAssignments, schedulable, defensesDue, pendingAccounts,
  ] = await Promise.all([
    Student.countDocuments({}),
    Teacher.countDocuments({}),
    Subject.aggregate([{ $match: { academicYear: YEAR } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Application.aggregate([{ $match: { academicYear: YEAR } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    buildReportRows({}),                       // students: assigned / pending / unassigned
    listDossiers({ page: 1, limit: 1 }),       // dossiers: complete / incomplete
    Defense.aggregate([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          archived: { $sum: { $cond: [{ $ifNull: ["$archivedAt", false] }, 1, 0] } },
        },
      },
    ]),
    Defense.distinct("assignment", { status: DEFENSE_STATUS.REPORT_DEPOSITED, active: true }),
    Assignment.countDocuments({ academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE }),
    listSchedulableAssignments(),
    // trusted(): our own "$lte" operator must pass the anti-injection filter (Day 2)
    Defense.countDocuments({
      status: DEFENSE_STATUS.SCHEDULED, active: true, date: mongoose.trusted({ $lte: todayUtc() }),
    }),
    User.countDocuments({ status: USER_STATUS.PENDING }),
  ]);

  const subjects = toCounts(subjectGroups, Object.values(SUBJECT_STATUS));
  const applications = toCounts(applicationGroups, Object.values(APPLICATION_STATUS));
  const defenses = toCounts(defenseGroups, Object.values(DEFENSE_STATUS));
  const archived = defenseGroups.reduce((sum, group) => sum + group.archived, 0);
  const awaitingReview = subjects[SUBJECT_STATUS.SUBMITTED] + subjects[SUBJECT_STATUS.UNDER_REVIEW];

  // What needs the administrator now. Only the items that are not zero are kept.
  const pendingActions = [
    { key: "subjects_to_review", count: awaitingReview },
    { key: "dossiers_ready", count: schedulable.length },
    { key: "defenses_due", count: defensesDue },
    { key: "reports_missing", count: defenses[DEFENSE_STATUS.COMPLETED] },
    { key: "dossiers_to_archive", count: defenses[DEFENSE_STATUS.REPORT_DEPOSITED] - archived },
    { key: "accounts_pending", count: pendingAccounts },
  ].filter((action) => action.count > 0);

  return {
    generatedAt: new Date(),
    academicYear: YEAR,
    students: { ...studentReport.summary, total: studentTotal },
    teachers: { total: teacherTotal },
    subjects: {
      proposed: Object.values(SUBJECT_STATUS).reduce((sum, key) => sum + subjects[key], 0) - subjects[SUBJECT_STATUS.DRAFT],
      validated: subjects[SUBJECT_STATUS.VALIDATED] + subjects[SUBJECT_STATUS.CLOSED], // ever validated
      refused: subjects[SUBJECT_STATUS.REFUSED],
      published: subjects[SUBJECT_STATUS.VALIDATED],                                   // open to applications
      awaitingReview,
    },
    applications: {
      total: Object.values(applications).reduce((sum, count) => sum + count, 0),
      ...applications,
    },
    projects: {
      inProgress: Math.max(activeAssignments - finishedAssignments.length, 0),
      finished: finishedAssignments.length,
    },
    dossiers: dossierPage.summary,
    defenses: {
      scheduled: defenses[DEFENSE_STATUS.SCHEDULED],
      completed: defenses[DEFENSE_STATUS.COMPLETED],
      reportDeposited: defenses[DEFENSE_STATUS.REPORT_DEPOSITED],
      realised: defenses[DEFENSE_STATUS.COMPLETED] + defenses[DEFENSE_STATUS.REPORT_DEPOSITED],
      cancelled: defenses[DEFENSE_STATUS.CANCELLED],
      archived,
    },
    reports: { deposited: defenses[DEFENSE_STATUS.REPORT_DEPOSITED] },
    pendingActions,
  };
}