// =====================================================
// frontend/src/components/documents/DocumentCard.jsx
// One document of a dossier: state, current file, download, deposit form
// (only if allowed), the reason why it is blocked, and the version history.
//   item    : one entry of dossier.items from the API
//   viewer  : "student" | "teacher"
//   onUpload(file): deposits the document (promise)
// What is allowed comes from the API (item.upload), which applies the
// same rules as the server.
// =====================================================

import { Download, FileText } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Button from "../ui/Button.jsx";
import DocumentStatusBadge from "./DocumentStatusBadge.jsx";
import DocumentUploadForm from "./DocumentUploadForm.jsx";
import VersionHistory from "./VersionHistory.jsx";
import { ROLE_LABELS } from "../../config/app.js";
import { BLOCKED_REASONS, DOCUMENT_TYPES } from "../../config/documents.js";
import { useDocumentDownload } from "../../hooks/useDocumentDownload.js";
import { buildFileName } from "../../utils/documentFiles.js";
import { formatDateTime, formatFileSize } from "../../utils/format.js";

// Who deposits this document, as written for the viewer
function depositor(item, viewer) {
  if (item.uploader === "teacher") return viewer === "teacher" ? "vous" : "votre encadrant";
  return viewer === "student" ? "vous" : "l'étudiant";
}

export default function DocumentCard({ item, viewer, studentNumber, onUpload }) {
  const downloader = useDocumentDownload();
  const info = DOCUMENT_TYPES[item.type];
  const { document, upload } = item;
  const latest = document?.versions[0] ?? null;

  const blockedMessage =
    !upload.allowed && upload.reason !== "not_your_document" ? BLOCKED_REASONS[upload.reason] : null;

  return (
    <article className="doc-card">
      <div className="doc-card__head">
        <div>
          <h3>{info?.label ?? item.type}</h3>
          <p className="text-muted">{info?.description}</p>
        </div>
        <DocumentStatusBadge status={item.status} />
      </div>

      {latest ? (
        <div className="doc-card__current">
          <div className="doc-card__file">
            <FileText size={22} aria-hidden="true" />
            <div>
              <strong>{latest.originalName}</strong>
              <div className="text-muted">
                Version {latest.versionNumber} · {formatFileSize(latest.sizeBytes)} · déposée le{" "}
                {formatDateTime(latest.uploadedAt)} par {ROLE_LABELS[latest.uploadedByRole] ?? "—"}
              </div>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            disabled={downloader.busyKey === `${document.id}-${latest.versionNumber}`}
            onClick={() =>
              downloader.download({
                documentId: document.id,
                versionNumber: latest.versionNumber,
                fileName: buildFileName(item.type, latest.versionNumber, studentNumber),
              })
            }
          >
            Télécharger
          </Button>
        </div>
      ) : (
        <p className="text-muted">
          {upload.reason === "not_your_document"
            ? `En attente du dépôt par ${depositor(item, viewer)}.`
            : "Aucun fichier déposé pour le moment."}
        </p>
      )}

      {downloader.error && <Alert tone="error">{downloader.error}</Alert>}

      {upload.allowed && (
        <DocumentUploadForm replacing={Boolean(document)} onUpload={onUpload} />
      )}
      {blockedMessage && <Alert tone="info">{blockedMessage}</Alert>}

      {document && document.versions.length > 1 && (
        <VersionHistory
          document={document}
          type={item.type}
          studentNumber={studentNumber}
          downloader={downloader}
        />
      )}
    </article>
  );
}