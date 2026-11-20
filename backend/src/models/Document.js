// =====================================================
// backend/src/models/Document.js
// One document slot per (assignment, type), with its full
// version history. The file itself is stored on disk (Day 17);
// here we keep only metadata and its SHA-256 fingerprint.
// =====================================================

import mongoose from "mongoose";
import { DOCUMENT_TYPE, SHA256_REGEX } from "../config/constants.js";

const { ObjectId } = mongoose.Schema.Types;

const versionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true, min: 1 },
    storedFileName: { type: String, required: true }, // random name chosen by the server
    originalFileName: { type: String, trim: true, maxlength: 255 }, // display only, never used as a path
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    sha256: { type: String, required: true, match: [SHA256_REGEX, "Invalid SHA-256 hash."] },
    uploadedBy: { type: ObjectId, ref: "User", required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    assignment: { type: ObjectId, ref: "Assignment", required: true },
    // Each document is tied to the student, the subject and the supervisor
    student: { type: ObjectId, ref: "Student", required: true },
    subject: { type: ObjectId, ref: "Subject", required: true },
    supervisor: { type: ObjectId, ref: "Teacher", required: true },
    type: { type: String, enum: Object.values(DOCUMENT_TYPE), required: true },
    defense: { type: ObjectId, ref: "Defense" }, // only for the defense report
    versions: { type: [versionSchema], default: [] },
    currentVersion: { type: Number, default: 1 },
  },
  { timestamps: true }
);

// One slot per type and per assignment
documentSchema.index({ assignment: 1, type: 1 }, { unique: true });
documentSchema.index({ student: 1 });
documentSchema.index({ supervisor: 1 });

// SECURITY: the server-side file name is never sent to clients
documentSchema.set("toJSON", {
  transform: (doc, ret) => {
    if (Array.isArray(ret.versions)) {
      ret.versions = ret.versions.map(({ storedFileName, ...safe }) => safe);
    }
    delete ret.__v;
    return ret;
  },
});

export const DocumentFile = mongoose.model("Document", documentSchema);