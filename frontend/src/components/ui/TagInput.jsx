// =====================================================
// frontend/src/components/ui/TagInput.jsx
// Type a technology, press Enter (or comma) to add it as a tag.
// Backspace on an empty field removes the last tag.
// =====================================================

import { useId, useState } from "react";
import { X } from "lucide-react";

export default function TagInput({
  label, tags, onChange, max, maxLength, hint, error, placeholder,
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const [draft, setDraft] = useState("");
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  function addTag(raw) {
    const value = raw.trim();
    if (!value) return;
    setDraft("");
    const alreadyThere = tags.some((tag) => tag.toLowerCase() === value.toLowerCase());
    if (alreadyThere || tags.length >= max) return;
    onChange([...tags, value.slice(0, maxLength)]);
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault(); // Enter must not submit the whole form
      addTag(draft);
    } else if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  }

  return (
    <div className={`field${error ? " field--error" : ""}`}>
      <label className="field__label" htmlFor={id}>{label}</label>
      <div className="tag-input">
        {tags.length > 0 && (
          <ul className="chips" aria-label="Technologies ajoutées">
            {tags.map((tag) => (
              <li key={tag} className="chip">
                {tag}
                <button
                  type="button"
                  className="chip__remove"
                  onClick={() => onChange(tags.filter((current) => current !== tag))}
                  aria-label={`Retirer ${tag}`}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          id={id}
          className="field__input"
          value={draft}
          maxLength={maxLength}
          placeholder={tags.length >= max ? `Maximum ${max} atteint` : placeholder}
          disabled={tags.length >= max}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => addTag(draft)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
        />
      </div>
      {hint && <p id={hintId} className="field__hint">{hint}</p>}
      {error && <p id={errorId} className="field__error">{error}</p>}
    </div>
  );
}