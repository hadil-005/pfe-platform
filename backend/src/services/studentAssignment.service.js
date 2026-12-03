// =====================================================
// backend/src/services/studentAssignment.service.js
// "Mon projet": the student's own active assignment, with the subject
// and the supervisor. Explicit whitelists: no seat, no internal ids of
// users, no review data.
// =====================================================

import { RULES, ASSIGNMENT_STATUS } from "../config/constants.js";
import { Assignment } from "../models/index.js";

const YEAR = RULES.CURRENT_ACADEMIC_YEAR;

export async function getStudentAssignment(user) {
  const studentId = user.student?._id ?? user.student;

  const assignment = await Assignment.findOne({
    student: studentId, academicYear: YEAR, status: ASSIGNMENT_STATUS.ACTIVE,
  })
    .populate({
      path: "subject",
      select: "title domain description problem objectives technologies prerequisites constraints",
    })
    .populate("teacher", "firstName lastName email department");

  if (!assignment || !assignment.subject || !assignment.teacher) return null;

  const { subject, teacher } = assignment;
  return {
    id: String(assignment._id),
    assignedAt: assignment.assignedAt,
    subject: {
      id: String(subject._id),
      title: subject.title,
      domain: subject.domain ?? null,
      description: subject.description,
      problem: subject.problem,
      objectives: subject.objectives,
      technologies: [...(subject.technologies || [])],
      prerequisites: subject.prerequisites ?? "",
      constraints: subject.constraints ?? "",
    },
    // A student may contact the supervisor he has been assigned to
    supervisor: {
      name: `${teacher.firstName} ${teacher.lastName}`,
      email: teacher.email,
      department: teacher.department ?? null,
    },
  };
}