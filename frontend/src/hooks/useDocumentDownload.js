// =====================================================
// frontend/src/hooks/useDocumentDownload.js
// Downloads a document (authenticated request) and saves it.
//   const downloader = useDocumentDownload();
//   downloader.download({ documentId, versionNumber, fileName });
//   downloader.busyKey  -> "<documentId>-<version>" while a download runs
//   downloader.error    -> French message, or ""
// =====================================================

import { useState } from "react";
import { downloadDocument } from "../api/documents.js";
import { toFrenchMessage } from "../api/errorMessages.js";
import { saveBlob } from "../utils/download.js";

export function useDocumentDownload() {
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");

  async function download({ documentId, versionNumber, fileName }) {
    setBusyKey(`${documentId}-${versionNumber}`);
    setError("");
    try {
      const blob = await downloadDocument(documentId, versionNumber);
      saveBlob(blob, fileName);
    } catch (caught) {
      setError(toFrenchMessage(caught));
    } finally {
      setBusyKey("");
    }
  }

  return { busyKey, error, download };
}