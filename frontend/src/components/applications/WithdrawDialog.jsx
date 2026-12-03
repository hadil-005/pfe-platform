// =====================================================
// frontend/src/components/applications/WithdrawDialog.jsx
// Confirmation window for withdrawing an application.
// "pending" comes from useWithdrawApplication (application or null).
// =====================================================

import ConfirmDialog from "../ui/ConfirmDialog.jsx";

export default function WithdrawDialog({ pending, busy, onConfirm, onCancel }) {
  return (
    <ConfirmDialog
      open={Boolean(pending)}
      busy={busy}
      tone="danger"
      title="Retirer cette candidature ?"
      confirmLabel="Retirer ma candidature"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>
        Votre candidature à « {pending?.subject?.title} » sera retirée. Vous pourrez la
        renouveler plus tard si le sujet reste disponible.
      </p>
    </ConfirmDialog>
  );
}