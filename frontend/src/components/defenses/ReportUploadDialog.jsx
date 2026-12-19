// =====================================================
// frontend/src/components/defenses/ReportUploadDialog.jsx
// The window to deposit (or replace) the defense report.
// "defense" is the defense concerned, or null when the window is closed.
// =====================================================

import ModalDialog from "../ui/ModalDialog.jsx";
import DocumentUploadForm from "../documents/DocumentUploadForm.jsx";
import { uploadDefenseReport } from "../../api/defenses.js";

export default function ReportUploadDialog({ defense, onClose, onUploaded }) {
  return (
    <ModalDialog open={Boolean(defense)} title="Rapport de soutenance" onClose={onClose}>
      {defense && (
        <>
          <p className="text-muted">
            Soutenance de <strong>{defense.student?.name}</strong>. Le rapport officiel (PDF) peut contenir
            les observations du jury, la décision finale et la note attribuée.
          </p>
          <DocumentUploadForm
            replacing={Boolean(defense.report)}
            onUpload={async (file) => {
              await uploadDefenseReport(defense.id, file);
              onUploaded(defense);
            }}
          />
        </>
      )}
    </ModalDialog>
  );
}