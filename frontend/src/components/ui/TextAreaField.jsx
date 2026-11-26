// =====================================================
// frontend/src/components/ui/TextAreaField.jsx
// A labelled multi-line field with a character counter.
// =====================================================

import { useId } from "react";

export default function TextAreaField({ label, error, hint, maxLength, value, ...textareaProps }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`field${error ? " field--error" : ""}`}>
      <label className="field__label" htmlFor={id}>{label}</label>
      <textarea
        id={id}
        className="field__input"
        value={value}
        maxLength={maxLength}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedBy}
        {...textareaProps}
      />
      <div className="field__meta">
        {hint && <p id={hintId} className="field__hint">{hint}</p>}
        {maxLength && <p className="field__counter">{value.length} / {maxLength}</p>}
      </div>
      {error && <p id={errorId} className="field__error">{error}</p>}
    </div>
  );
}