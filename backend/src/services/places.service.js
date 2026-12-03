// =====================================================
// backend/src/services/places.service.js
// How many places are taken in each subject.
// A place is taken by an ACTIVE assignment.
// =====================================================

import { ASSIGNMENT_STATUS } from "../config/constants.js";
import { Assignment } from "../models/index.js";

// subjectIds: array of ObjectId. Returns a Map: subject id (text) -> number taken
export async function takenPlacesBySubject(subjectIds) {
  if (subjectIds.length === 0) return new Map();

  const grouped = await Assignment.aggregate([
    { $match: { subject: { $in: subjectIds }, status: ASSIGNMENT_STATUS.ACTIVE } },
    { $group: { _id: "$subject", count: { $sum: 1 } } },
  ]);
  return new Map(grouped.map(({ _id, count }) => [String(_id), count]));
}
