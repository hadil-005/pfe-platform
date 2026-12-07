// =====================================================
// frontend/src/components/documents/FileDropZone.jsx
// Choose a file with the button, or drop it on the box.
// The chosen file is shown below. Checks are made by the parent.
// =====================================================

import { useId, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { CLIENT_UPLOAD } from "../../config/documents.js";
import { formatFileSize } from "../../utils/format.js";

export default function FileDropZone({ file, onSelect, disabled = false, hasError = false }) {
  const hintId = useId();
  const [dragging, setDragging] = useState(false);

  function pick(files) {
    const first = files?.[0];
    if (first) onSelect(first);
  }

  return (
    <div
      className={`dropzone${dragging ? " is-dragging" : ""}${hasError ? " dropzone--error" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) pick(event.dataTransfer.files);
      }}
    >
      <Upload size={24} aria-hidden="true" />
      <input
        type="file"
        accept={CLIENT_UPLOAD.ACCEPT}
        disabled={disabled}
        aria-label="Choisir un fichier PDF"
        aria-describedby={hintId}
        onChange={(event) => pick(event.target.files)}
      />
      <p id={hintId} className="text-muted">
        ou glissez-déposez votre PDF ici (PDF uniquement, {CLIENT_UPLOAD.MAX_MB} Mo maximum)
      </p>
      {file && (
        <p className="dropzone__file">
          <FileText size={18} aria-hidden="true" />
          <span>{file.name} ({formatFileSize(file.size)})</span>
        </p>
      )}
    </div>
  );
}