// =====================================================
// backend/src/services/admin.service.js
// Administrator operations: account provisioning, account
// status, user list, audit-log list.
// =====================================================

import mongoose from "mongoose";
import { ROLES, USER_STATUS } from "../config/constants.js";
import { Student, Teacher, User, AuditLog } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { logAudit } from "../utils/audit.js";
import { toPublicUser } from "../utils/userPayload.js";
import { normalizeText } from "../utils/text.js";
import { destroyAllSessionsOfUser } from "./session.service.js";

// What an administrator sees about a user (never hashes or tokens)
export function toAdminUserView(user) {
  return { ...toPublicUser(user), status: user.status, lastLoginAt: user.lastLoginAt ?? null };
}

function populateProfile(query) {
  return query
    .populate("student", "firstName lastName studentNumber")
    .populate("teacher", "firstName lastName teacherNumber");
}

// Creates a PENDING account for every student / teacher record that has none.
// Email and role come from the institutional record, never from a request.
export async function provisionAccounts(admin, req) {
  const stats = { students: 0, teachers: 0, skipped: 0 };

  const studentIdsWithAccount = (await User.distinct("student", { role: ROLES.STUDENT })).filter(Boolean);
  const teacherIdsWithAccount = (await User.distinct("teacher", { role: ROLES.TEACHER })).filter(Boolean);

  // mongoose.trusted(): our own "$nin" operator must be allowed through the
  // anti-injection filter enabled on Day 2 (it blocks "$" operators otherwise).
  const students = await Student.find({ _id: mongoose.trusted({ $nin: studentIdsWithAccount }) }).lean();
  const teachers = await Teacher.find({ _id: mongoose.trusted({ $nin: teacherIdsWithAccount }) }).lean();

  async function createAccount(record, role, field) {
    try {
      await User.create({ email: record.email, role, [field]: record._id, status: USER_STATUS.PENDING });
      return true;
    } catch (error) {
      if (error.code === 11000) return false; // email already used by another account
      throw error;
    }
  }

  for (const student of students) {
    (await createAccount(student, ROLES.STUDENT, "student")) ? stats.students++ : stats.skipped++;
  }
  for (const teacher of teachers) {
    (await createAccount(teacher, ROLES.TEACHER, "teacher")) ? stats.teachers++ : stats.skipped++;
  }

  await logAudit({
    req, actor: admin, action: "account.provision", outcome: "success", details: { ...stats },
  });
  return stats;
}

export async function setUserStatus(admin, targetId, requestedStatus, req) {
  if (String(admin._id) === String(targetId)) {
    throw new AppError("You cannot change the status of your own account.", 400);
  }

  const target = await populateProfile(User.findById(targetId).select("+passwordHash"));
  if (!target) throw new AppError("User not found.", 404);

  // An account that never chose a password goes back to "pending", not "active"
  let newStatus = requestedStatus;
  if (requestedStatus === USER_STATUS.ACTIVE && !target.passwordHash) {
    newStatus = USER_STATUS.PENDING;
  }

  const previousStatus = target.status;
  await User.updateOne({ _id: target._id }, { $set: { status: newStatus } });
  if (newStatus === USER_STATUS.DISABLED) {
    await destroyAllSessionsOfUser(target._id); // cut off immediately
  }

  await logAudit({
    req, actor: admin, action: "account.status_change", outcome: "success",
    resourceType: "user", resourceId: target._id,
    details: { from: previousStatus, to: newStatus },
  });

  target.status = newStatus;
  return target;
}

export async function listUsers({ q, role, status, page, limit }) {
  const filter = {};
  if (role) filter.role = role;
  if (status) filter.status = status;

  const [users, grouped] = await Promise.all([
    populateProfile(User.find(filter).sort({ createdAt: -1, _id: 1 })),
    User.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);

  // Search in memory: accent-insensitive, and the text never becomes a database pattern
  let views = users.map(toAdminUserView);
  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    views = views.filter((view) => {
      const haystack = normalizeText([view.email, view.displayName, view.firstName, view.lastName].join(" "));
      return words.every((word) => haystack.includes(word));
    });
  }

  // Counters for the status tabs (independent from the filters)
  const counts = { active: 0, pending: 0, disabled: 0 };
  for (const { _id, count } of grouped) counts[_id] = count;

  return {
    items: views.slice((page - 1) * limit, page * limit),
    page,
    limit,
    total: views.length,
    pages: Math.max(1, Math.ceil(views.length / limit)),
    counts,
  };
}

export async function listAuditLogs({ action, outcome, page, limit }) {
  const filter = {};
  if (action) filter.action = action;
  if (outcome) filter.outcome = outcome;

  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("-__v").lean(),
    AuditLog.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}