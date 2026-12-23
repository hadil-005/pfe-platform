// =====================================================
// backend/src/utils/indexCheck.js
// Lists the database indexes that the models declare and that do not exist.
// Several rules of the platform (one assignment per student, one booking per
// teacher and slot, single-use links...) are guaranteed by UNIQUE indexes: if one
// is missing, the rule silently stops being enforced. In production the application
// refuses to start in that case (see server.js).
// A TEXT index (the catalogue search) is stored by MongoDB under internal names
// (_fts / _ftsx), with the searched fields listed in "weights": it is recognised that way.
// =====================================================

import mongoose from "mongoose";
import "../models/index.js";

const isTextIndex = (keys) => Object.values(keys).includes("text");

export async function findMissingIndexes() {
  const missing = [];
  for (const name of mongoose.modelNames()) {
    const model = mongoose.model(name);
    let existing;
    try {
      existing = await model.collection.indexes();
    } catch (error) {
      if (error.codeName !== "NamespaceNotFound") throw error;
      existing = []; // the collection does not exist yet
    }
    const present = new Set(existing.map((index) => JSON.stringify(index.key)));

    for (const [keys] of model.schema.indexes()) {
      let found;
      if (isTextIndex(keys)) {
        const fields = Object.keys(keys).filter((field) => keys[field] === "text");
        found = existing.some(
          (index) => index.key?._fts === "text" && fields.every((field) => field in (index.weights ?? {}))
        );
      } else {
        found = present.has(JSON.stringify(keys));
      }
      if (!found) missing.push(`${model.collection.collectionName} ${JSON.stringify(keys)}`);
    }
  }
  return missing;
}