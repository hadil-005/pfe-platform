// =====================================================
// backend/src/models/Room.js
// A defense room.
// =====================================================

import mongoose from "mongoose";

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    building: { type: String, trim: true, maxlength: 80 },
    capacity: { type: Number, min: 1, max: 1000 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Room = mongoose.model("Room", roomSchema);