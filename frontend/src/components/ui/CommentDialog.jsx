// =====================================================
// frontend/src/components/ui/CommentDialog.jsx
// Confirmation window that REQUIRES a written reason (native <dialog>).
// The text area lives in an inner component that exists only while the
// window is open: it starts empty every time.
// =====================================================

import { useEffect, useId, useRef, useState } from "react";
import Button from "./Button.jsx";
import TextAreaField from "./TextAreaField.jsx";

function CommentBody({
  label, hint, minLength, maxLength, confirmLabel, tone, busy, onConfirm, onCancel,
}) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  function handleConfirm() {
    const clean = comment.trim();
    if (clean.length < minLength) {
      setError(`Saisissez au moins ${minLength} caractères.`);
      return;
    }
    onConfirm(clean);
  }

  return (
    <>
      <div className="dialog__body">
        <TextAreaField
          label={label}
          hint={hint}
          maxLength={maxLength}
          value={comment}
          error={error}
          onChange={(event) => {
            setComment(event.target.value);
            setError("");
          }}
        />
      </div>
      <div className="dialog__actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>Annuler</Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={handleConfirm} disabled={busy}>
          {busy ? "Veuillez patienter…" : confirmLabel}
        </Button>
      </div>
    </>
  );
}

export default function CommentDialog({
  open, title, description, busy = false, onCancel, ...bodyProps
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
      {description && <p className="dialog__intro">{description}</p>}
      {open && <CommentBody busy={busy} onCancel={onCancel} {...bodyProps} />}
    </dialog>
  );
}