// =====================================================
// frontend/src/components/ui/Pagination.jsx
// "Précédent  Page 2 sur 5  Suivant". Hidden when there is only one page.
// =====================================================

import Button from "./Button.jsx";

export default function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;

  return (
    <nav className="pagination" aria-label="Pagination">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Précédent
      </Button>
      <span>Page {page} sur {pages}</span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Suivant
      </Button>
    </nav>
  );
}