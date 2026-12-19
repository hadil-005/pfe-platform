// =====================================================
// frontend/src/components/ui/ModalDialog.jsx
// A window (native <dialog>) holding any content. Its content only exists
// while the window is open, so a form inside it starts empty every time.
// =====================================================

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export default function ModalDialog({ open, title, onClose, children }) {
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
      className="dialog dialog--wide"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault(); // Escape: we decide
        onClose();
      }}
    >
      <div className="dialog__header">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          style={{ display: "inline-flex" }}
          aria-label="Fermer"
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="dialog__content">{open && children}</div>
    </dialog>
  );
}