// =====================================================
// frontend/src/components/ui/SelectField.jsx
// A labelled drop-down list. options = [{ value, label }]
// =====================================================

import { useId } from "react";

export default function SelectField({ label, error, hint, options, ...selectProps }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`field${error ? " field--error" : ""}`}>
      <label className="field__label" htmlFor={id}>{label}</label>
      <select
        id={id}
        className="field__input"
        aria-invalid={error ? "true" : undefined}
        aria-describedby={describedBy}
        {...selectProps}
      >
         {options.map(({ value, label: optionLabel, disabled }) => (
          <option key={value} value={value} disabled={disabled}>{optionLabel}</option>
        ))}
      </select>
      {hint && <p id={hintId} className="field__hint">{hint}</p>}
      {error && <p id={errorId} className="field__error">{error}</p>}
    </div>
  );
}