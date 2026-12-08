// =====================================================
// frontend/src/components/dossiers/DossierDocumentCell.jsx
// One document in the tracking table: "Déposé" with its actions, or
// "Manquant". Removing is blocked while a defense is scheduled (the
// backend refuses it too).
// =====================================================

import { Download, Trash2 } from "lucide-react";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import { formatDate } from "../../utils/format.js";

export default function DossierDocumentCell({ cell, locked, downloading, onDownload, onDelete }) {
  if (!cell.present) return <Badge tone="warning">Manquant</Badge>;

  return (
    <div className="table-cell-stack">
      <Badge tone="success">Déposé · v{cell.currentVersion}</Badge>
      <span className="text-muted">{formatDate(cell.updatedAt)}</span>
      <div className="cell-actions">
        <Button variant="secondary" size="sm" icon={Download} disabled={downloading} onClick={onDownload}>
          Télécharger
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon={Trash2}
          disabled={locked}
          title={locked ? "Soutenance programmée : annulez-la d'abord" : undefined}
          onClick={onDelete}
        >
          Retirer
        </Button>
      </div>
    </div>
  );
}