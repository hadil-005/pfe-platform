// =====================================================
// frontend/src/components/ui/ProcessSteps.jsx
// The six steps of the PFE process (as in your screenshot).
// =====================================================

// ---------- CONFIGURATION ----------
const STEPS = [
  "Sujets et validation",
  "Catalogue, candidatures",
  "Affectation",
  "Dossier documentaire",
  "Soutenances et jury",
  "Rapport et archivage",
];
// -----------------------------------

export default function ProcessSteps() {
  return (
    <ol className="process-steps" aria-label="Déroulement du processus PFE">
      {STEPS.map((step) => (
        <li key={step} className="process-steps__item">{step}</li>
      ))}
    </ol>
  );
}