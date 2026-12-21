// =====================================================
// backend/src/services/audit.service.js
// Reading the audit log (administrator only). The log is never modified here.
//  - Dates are filtered on the identifier of the record (it contains its
//    creation time), the search text is turned into a list of authors first:
//    nothing the user types becomes a database pattern.
//  - The "details" of an event are cleaned before leaving the server: no field
//    named like a secret, nothing nested, nothing long.
// =====================================================

import mongoose from "mongoose";
import { AuditLog, User } from "../models/index.js";
import { normalizeText } from "../utils/text.js";

// ---------- CONFIGURATION ----------
const SENSITIVE_KEY = /token|password|secret|hash|cookie|authorization/i;
const MAX_VALUE_LENGTH = 200;
const DAY_MS = 24 * 3600 * 1000;
// -----------------------------------

export function sanitizeDetails(details) {
  if (!details || typeof details !== "object") return {};
  const clean = {};
  for (const [key, value] of Object.entries(details)) {
    if (SENSITIVE_KEY.test(key) || value === null || value === undefined) continue;
    if (typeof value === "string") clean[key] = value.slice(0, MAX_VALUE_LENGTH);
    else if (typeof value === "number" || typeof value === "boolean") clean[key] = value;
    else clean[key] = "[objet]"; // nested data is never dumped
  }
  return clean;
}

const startOfDay = (text) => new Date(`${text}T00:00:00.000Z`);
// An identifier built from a date: records created after that moment have a larger one
const idAt = (date) => mongoose.Types.ObjectId.createFromTime(Math.floor(date.getTime() / 1000));

export async function listAuditEvents({ q, action, outcome, from, to, page, limit }) {
  const filter = {};
  if (action) filter.action = action;
  if (outcome) filter.outcome = outcome;
  if (from || to) {
    const range = {};
    if (from) range.$gte = idAt(startOfDay(from));
    if (to) range.$lt = idAt(new Date(startOfDay(to).getTime() + DAY_MS)); // up to the end of that day
    filter._id = mongoose.trusted(range);
  }

  // The search text looks for AUTHORS (by e-mail or name)
  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    const users = await User.find({}).select("email displayName").lean();
    const authorIds = users
      .filter((user) => {
        const haystack = normalizeText(`${user.email} ${user.displayName ?? ""}`);
        return words.every((word) => haystack.includes(word));
      })
      .map((user) => user._id);
    filter.actor = mongoose.trusted({ $in: authorIds });
  }

  const [events, total, actions] = await Promise.all([
    AuditLog.find(filter).sort({ _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
    AuditLog.distinct("action"),
  ]);

  const actorIds = [...new Set(events.map((event) => event.actor).filter(Boolean).map(String))];
  const actors = actorIds.length
    ? await User.find({ _id: mongoose.trusted({ $in: actorIds }) }).select("email role displayName").lean()
    : [];
  const actorById = new Map(actors.map((user) => [String(user._id), user]));

  return {
    items: events.map((event) => {
      const author = event.actor ? actorById.get(String(event.actor)) : null;
      return {
        id: String(event._id),
        createdAt: event.createdAt ?? event._id.getTimestamp(),
        action: event.action,
        outcome: event.outcome,
        actor: author
          ? { id: String(author._id), email: author.email, role: author.role, displayName: author.displayName ?? null }
          : null,
        resourceType: event.resourceType ?? null,
        resourceId: event.resourceId ? String(event.resourceId) : null,
        ip: event.ip ?? null,
        details: sanitizeDetails(event.details),
      };
    }),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    actions: actions.sort(),
  };
}