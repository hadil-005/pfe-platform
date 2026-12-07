// =====================================================
// frontend/src/components/documents/DocumentUploadForm.jsx
// Choose a PDF, check it, send it. "onUpload(file)" must return a promise
// that fails with an ApiError when the server refuses the file.
// =====================================================

import { useState } from "react";
import { Send } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Button from "../ui/Button.jsx";
import FileDropZone from "./FileDropZone.jsx";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { CLIENT_UPLOAD } from "../../config/documents.js";

// Quick checks to catch mistakes early (the backend checks the real content)
function checkFile(file) {
  if (!file.name.toLowerCase().endsWith(CLIENT_UPLOAD.EXTENSION)) return "Seuls les fichiers PDF sont acceptés.";
  if (file.size === 0) return "Le fichier est vide.";
  if (file.size > CLIENT_UPLOAD.MAX_MB * 1024 * 1024) return `Le fichier dépasse ${CLIENT_UPLOAD.MAX_MB} Mo.`;
  return "";
}

export default function DocumentUploadForm({ replacing, onUpload }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function handleSelect(candidate) {
    const problem = checkFile(candidate);
    setError(problem);
    setFile(problem ? null : candidate);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!file) {
      setError("Choisissez d'abord un fichier PDF.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onUpload(file);
      setFile(null);
    } catch (caught) {
      setError(toFrenchMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <FileDropZone file={file} onSelect={handleSelect} disabled={busy} hasError={Boolean(error)} />
      {error && <Alert tone="error">{error}</Alert>}
      {busy && <Alert tone="info">Envoi et vérification du fichier en cours…</Alert>}
      {replacing && !busy && (
        <p className="text-muted">Les versions précédentes sont conservées dans l'historique.</p>
      )}
      <div>
        <Button type="submit" icon={Send} disabled={busy || !file}>
          {replacing ? "Envoyer la nouvelle version" : "Envoyer le fichier"}
        </Button>
      </div>
    </form>
  );
}