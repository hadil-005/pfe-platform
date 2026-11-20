// =====================================================
// backend/src/models/TimeSlot.js
// A defense time slot of the day (e.g. 08:30 - 09:30).
// =====================================================

import mongoose from "mongoose";
import { TIME_REGEX } from "../config/constants.js";

const timeSlotSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 40 },
    startTime: { type: String, required: true, match: [TIME_REGEX, "Use the format HH:MM."] },
    endTime: { type: String, required: true, match: [TIME_REGEX, "Use the format HH:MM."] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

timeSlotSchema.pre("validate", function () {
  // "HH:MM" strings compare correctly in alphabetical order
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate("endTime", "The end time must be after the start time.");
  }
});

timeSlotSchema.index({ startTime: 1, endTime: 1 }, { unique: true });

export const TimeSlot = mongoose.model("TimeSlot", timeSlotSchema);