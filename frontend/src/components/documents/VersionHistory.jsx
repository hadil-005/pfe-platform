// =====================================================
// frontend/src/components/documents/VersionHistory.jsx
// All the versions of a document, newest first, each downloadable.
// The SHA-256 fingerprint proves the file was not modified.
// =====================================================

import { Download } from "lucide-react";
import Button from "../ui/Button.jsx";
import { ROLE_LABELS } from "../../config/app.js";
import { buildFileName } from "../../utils/documentFiles.js";
import { formatDateTime, formatFileSize } from "../../utils/format.js";

export default function VersionHistory({ document, type, studentNumber, downloader }) {
  return (
    <details className="version-history">
      <summary>Historique des versions ({document.versions.length})</summary>
      <ol className="version-list">
        {document.versions.map((version) => (
          <li key={version.versionNumber} className="version-item">
            <div>
              <strong>Version {version.versionNumber}</strong> · {version.originalName}
              <div className="text-muted">
                {formatDateTime(version.uploadedAt)} · {ROLE_LABELS[version.uploadedByRole] ?? "—"} ·{" "}
                {formatFileSize(version.sizeBytes)}
              </div>
              <div className="hash" title={version.sha256}>
                Empreinte SHA-256 : {version.sha256.slice(0, 16)}…
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              disabled={downloader.busyKey === `${document.id}-${version.versionNumber}`}
              onClick={() =>
                downloader.download({
                  documentId: document.id,
                  versionNumber: version.versionNumber,
                  fileName: buildFileName(type, version.versionNumber, studentNumber),
                })
              }
            >
              Télécharger
            </Button>
          </li>
        ))}
      </ol>
    </details>
  );
}