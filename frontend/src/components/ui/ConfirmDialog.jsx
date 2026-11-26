// =====================================================
// frontend/src/components/ui/ConfirmDialog.jsx
// Confirmation window built on the native <dialog> element:
// the browser traps the keyboard focus inside it and Escape closes it.
// =====================================================

import { useEffect, useId, useRef } from "react";
import Button from "./Button.jsx";

export default function ConfirmDialog({
  open, title, children, confirmLabel, tone = "primary", busy = false, onConfirm, onCancel,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault(); // Escape: we decide (not while an action is running)
        if (!busy) onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <div className="dialog__body">{children}</div>
      <div className="dialog__actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>Annuler</Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} disabled={busy}>
          {busy ? "Veuillez patienter…" : confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}