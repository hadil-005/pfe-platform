// =====================================================
// frontend/src/components/documents/DossierProgress.jsx
// "2 documents sur 3", which one is missing, and whether the dossier is
// complete (then the administration may schedule the defense).
// compact: only the bar and one sentence (teacher's list).
// =====================================================

import { Check, Circle } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Badge from "../ui/Badge.jsx";
import { DOCUMENT_TYPES } from "../../config/documents.js";

export default function DossierProgress({ dossier, compact = false }) {
  const total = dossier.items.length;
  const done = total - dossier.missing.length;
  const percent = Math.round((done / total) * 100);
  const missingLabels = dossier.missing.map((type) => DOCUMENT_TYPES[type]?.label ?? type);

  return (
    <div className="quota">
      <div className="quota__head">
        <strong>{done} document{done > 1 ? "s" : ""} sur {total}</strong>
        <Badge tone={dossier.complete ? "success" : "warning"}>
          {dossier.complete ? "Dossier complet" : "Dossier incomplet"}
        </Badge>
      </div>
      <div
        className="quota__bar"
        role="progressbar"
        aria-label="Documents déposés"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="quota__fill" style={{ width: `${percent}%` }} />
      </div>

      {!compact && (
        <ul className="checklist" aria-label="Documents obligatoires">
          {dossier.items.map((item) => (
            <li key={item.type} className={`checklist__item${item.status === "present" ? " is-done" : ""}`}>
              {item.status === "present"
                ? <Check size={16} aria-hidden="true" />
                : <Circle size={16} aria-hidden="true" />}
              <span>{DOCUMENT_TYPES[item.type]?.label}</span>
              <span className="sr-only">{item.status === "present" ? " (déposé)" : " (manquant)"}</span>
            </li>
          ))}
        </ul>
      )}

      {dossier.complete ? (
        <p className="text-muted">Les trois documents sont déposés : l'administration peut programmer la soutenance.</p>
      ) : (
        <p className="text-muted">Il reste à déposer : {missingLabels.join(", ")}.</p>
      )}

      {dossier.locked && (
        <Alert tone="info">
          Le dossier est verrouillé : une soutenance est programmée, aucun document ne peut plus être remplacé.
        </Alert>
      )}
    </div>
  );
}