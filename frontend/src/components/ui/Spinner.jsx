// =====================================================
// frontend/src/components/ui/Spinner.jsx
// <Spinner/> small loader, <FullPageSpinner/> centered on the page.
// =====================================================

export default function Spinner({ label = "Chargement…" }) {
  return (
    <span className="spinner" role="status">
      <span className="spinner__ring" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function FullPageSpinner() {
  return (
    <div className="fullpage-center">
      <Spinner />
    </div>
  );
}