// =====================================================
// backend/src/models/TeacherBooking.js
// One row per teacher involved in a scheduled defense (supervisor and jury
// members), at a date and a time slot.
// The unique index below is what makes it IMPOSSIBLE, even for two
// simultaneous requests, to book the same teacher twice at the same
// moment, whatever his role (supervisor in one defense, jury member in
// another...).
// =====================================================

import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const teacherBookingSchema = new mongoose.Schema(
  {
    teacher: { type: ObjectId, ref: "Teacher", required: true },
    date: { type: Date, required: true },                  // midnight UTC of the defense day
    timeSlot: { type: ObjectId, ref: "TimeSlot", required: true },
    defense: { type: ObjectId, ref: "Defense", required: true },
    role: { type: String, enum: ["supervisor", "president", "member"], required: true },
  },
  { timestamps: true }
);

teacherBookingSchema.index({ teacher: 1, date: 1, timeSlot: 1 }, { unique: true });
teacherBookingSchema.index({ defense: 1 });

export const TeacherBooking = mongoose.model("TeacherBooking", teacherBookingSchema);