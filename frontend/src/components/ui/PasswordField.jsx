// =====================================================
// frontend/src/components/ui/PasswordField.jsx
// Password input with a "show / hide" eye button.
// =====================================================

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordField({ label, error, hint, ...inputProps }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const [visible, setVisible] = useState(false);
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;
  const ToggleIcon = visible ? EyeOff : Eye;

  return (
    <div className={`field${error ? " field--error" : ""}`}>
      <label className="field__label" htmlFor={id}>{label}</label>
      <div className="password-input">
        <input
          id={id}
          className="field__input"
          type={visible ? "text" : "password"}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
        <button
          type="button"
          className="password-input__toggle"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          aria-pressed={visible}
        >
          <ToggleIcon size={18} aria-hidden="true" />
        </button>
      </div>
      {hint && <p id={hintId} className="field__hint">{hint}</p>}
      {error && <p id={errorId} className="field__error">{error}</p>}
    </div>
  );
}