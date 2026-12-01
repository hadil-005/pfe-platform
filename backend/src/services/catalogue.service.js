// =====================================================
// backend/src/services/catalogue.service.js
// What a STUDENT may see about subjects.
//
// THE visibility rule lives in ONE place: visibleSubjectsFilter().
// Only "validated" subjects of the current academic year are visible.
//
// Searching is done in memory, after loading the (few hundred at most)
// visible subjects. This makes the search insensitive to accents and
// capitals, and the search text never becomes a database pattern.
// If the catalogue ever grows to thousands of subjects, replace this
// part with a dedicated search index.
// =====================================================

import { RULES, SUBJECT_STATUS, ASSIGNMENT_STATUS } from "../config/constants.js";
import { Subject, Assignment } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { normalizeText } from "../utils/text.js";

// ---------- CONFIGURATION ----------
const SUMMARY_LENGTH = 240; // characters of the description shown in the list
// The ONLY fields loaded from the database (history, review notes... are never read)
const SUBJECT_FIELDS =
  "title domain description problem objectives technologies prerequisites constraints maxStudents teacher reviewedAt academicYear";
const TEACHER_FIELDS = "firstName lastName department";
// -----------------------------------

// The single visibility rule
function visibleSubjectsFilter(extra = {}) {
  return {
    academicYear: RULES.CURRENT_ACADEMIC_YEAR,
    status: SUBJECT_STATUS.VALIDATED,
    ...extra,
  };
}

function teacherView(teacher) {
  return teacher
    ? {
        id: String(teacher._id),
        name: `${teacher.firstName} ${teacher.lastName}`,
        department: teacher.department ?? null,
      }
    : null;
}

// How many places are already taken, for a list of subject ids
async function takenPlaces(subjectIds) {
  if (subjectIds.length === 0) return new Map();
  const grouped = await Assignment.aggregate([
    { $match: { subject: { $in: subjectIds }, status: ASSIGNMENT_STATUS.ACTIVE } },
    { $group: { _id: "$subject", count: { $sum: 1 } } },
  ]);
  return new Map(grouped.map(({ _id, count }) => [String(_id), count]));
}

function placesLeft(subject, taken) {
  return Math.max(subject.maxStudents - (taken.get(String(subject._id)) ?? 0), 0);
}

// ----- What the student receives (explicit whitelists) -----
function toListItem(subject, taken) {
  const summary = subject.description.length > SUMMARY_LENGTH
    ? `${subject.description.slice(0, SUMMARY_LENGTH).trimEnd()}…`
    : subject.description;
  return {
    id: String(subject._id),
    title: subject.title,
    domain: subject.domain ?? null,
    summary,
    technologies: [...(subject.technologies || [])],
    maxStudents: subject.maxStudents,
    placesLeft: placesLeft(subject, taken),
    teacher: teacherView(subject.teacher),
    publishedAt: subject.reviewedAt ?? null,
  };
}

function toDetailView(subject, taken) {
  return {
    id: String(subject._id),
    title: subject.title,
    domain: subject.domain ?? null,
    description: subject.description,
    problem: subject.problem,
    objectives: subject.objectives,
    technologies: [...(subject.technologies || [])],
    prerequisites: subject.prerequisites ?? "",
    constraints: subject.constraints ?? "",
    maxStudents: subject.maxStudents,
    placesLeft: placesLeft(subject, taken),
    academicYear: subject.academicYear,
    teacher: teacherView(subject.teacher),
    publishedAt: subject.reviewedAt ?? null,
  };
}

// Everything the search box looks into
function searchableText(subject) {
  return normalizeText(
    [
      subject.title,
      subject.description,
      subject.domain,
      (subject.technologies || []).join(" "),
      subject.teacher ? `${subject.teacher.firstName} ${subject.teacher.lastName}` : "",
    ].join(" ")
  );
}

export async function searchCatalogue({ q, domain, technology, teacher, sort, page, limit }) {
  // Domain and teacher are exact matches: the database does them
  const extra = {};
  if (domain) extra.domain = domain;
  if (teacher) extra.teacher = teacher;

  let subjects = await Subject.find(visibleSubjectsFilter(extra))
    .select(SUBJECT_FIELDS)
    .populate("teacher", TEACHER_FIELDS)
    .lean();

  // Technology: exact match, ignoring accents and capitals
  if (technology) {
    const wanted = normalizeText(technology);
    subjects = subjects.filter((subject) =>
      (subject.technologies || []).some((tech) => normalizeText(tech) === wanted)
    );
  }

  // Search box: every word typed must appear somewhere
  const words = normalizeText(q).split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    subjects = subjects.filter((subject) => {
      const haystack = searchableText(subject);
      return words.every((word) => haystack.includes(word));
    });
  }

  // Sorting
  if (sort === "recent") {
    subjects.sort((a, b) => new Date(b.reviewedAt ?? 0) - new Date(a.reviewedAt ?? 0));
  } else {
    subjects.sort((a, b) => a.title.localeCompare(b.title, "fr", { sensitivity: "base" }));
  }

  // Pagination
  const total = subjects.length;
  const pageItems = subjects.slice((page - 1) * limit, page * limit);
  const taken = await takenPlaces(pageItems.map((subject) => subject._id));

  return {
    items: pageItems.map((subject) => toListItem(subject, taken)),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getCatalogueSubject(subjectId) {
  // The visibility rule is part of the query: a hidden subject "does not exist"
  const subject = await Subject.findOne(visibleSubjectsFilter({ _id: subjectId }))
    .select(SUBJECT_FIELDS)
    .populate("teacher", TEACHER_FIELDS)
    .lean();
  if (!subject) throw new AppError("Resource not found.", 404);

  const taken = await takenPlaces([subject._id]);
  return toDetailView(subject, taken);
}

// Values offered by the filter drop-downs (only what exists in the visible catalogue)
export async function getCatalogueFilters() {
  const subjects = await Subject.find(visibleSubjectsFilter())
    .select("domain technologies teacher")
    .populate("teacher", "firstName lastName")
    .lean();

  const domains = new Map();
  const technologies = new Map(); // normalized key -> { value, count }
  const teachers = new Map();     // id -> { id, name, count }

  for (const subject of subjects) {
    if (subject.domain) domains.set(subject.domain, (domains.get(subject.domain) ?? 0) + 1);

    // A technology typed twice in one subject counts once
    const seen = new Set();
    for (const tech of subject.technologies || []) {
      const key = normalizeText(tech);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = technologies.get(key) ?? { value: tech, count: 0 };
      entry.count += 1;
      technologies.set(key, entry);
    }

    if (subject.teacher) {
      const id = String(subject.teacher._id);
      const entry = teachers.get(id) ?? {
        id, name: `${subject.teacher.firstName} ${subject.teacher.lastName}`, count: 0,
      };
      entry.count += 1;
      teachers.set(id, entry);
    }
  }

  const byName = (a, b) => a.localeCompare(b, "fr", { sensitivity: "base" });
  return {
    domains: [...domains].map(([value, count]) => ({ value, count })).sort((a, b) => byName(a.value, b.value)),
    technologies: [...technologies.values()].sort((a, b) => byName(a.value, b.value)),
    teachers: [...teachers.values()].sort((a, b) => byName(a.name, b.name)),
  };
}