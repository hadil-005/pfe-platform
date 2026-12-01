// =====================================================
// backend/src/utils/text.js
// Text normalisation for searching: "Détection" and "DETECTION"
// become the same word, so students are not blocked by accents or capitals.
// =====================================================

export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")                  // "é" becomes "e" + an accent mark
    .replace(/[\u0300-\u036f]/g, "")   // remove the accent marks
    .toLowerCase()
    .trim();
}