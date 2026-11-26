// =====================================================
// frontend/src/components/subjects/SubjectConfirmDialog.jsx
// The two confirmation windows: submit a subject / delete a draft.
// "pending" comes from useSubjectActions: { type, subject } or null.
// =====================================================

import ConfirmDialog from "../ui/ConfirmDialog.jsx";

export default function SubjectConfirmDialog({ pending, busy, onConfirm, onCancel }) {
  const subject = pending?.subject;
  const isSubmit = pending?.type === "submit";

  return (
    <ConfirmDialog
      open={Boolean(pending)}
      busy={busy}
      tone={isSubmit ? "primary" : "danger"}
      title={isSubmit ? "Soumettre ce sujet à l'administration ?" : "Supprimer ce brouillon ?"}
      confirmLabel={isSubmit ? "Soumettre" : "Supprimer"}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {isSubmit ? (
        <p>
          « {subject?.title} » sera envoyé à l'administration pour vérification. Vous ne pourrez
          plus le modifier tant qu'il n'aura pas été examiné.
        </p>
      ) : (
        <p>« {subject?.title} » sera supprimé définitivement. Cette action est irréversible.</p>
      )}
    </ConfirmDialog>
  );
}