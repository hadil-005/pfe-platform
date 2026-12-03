// =====================================================
// frontend/src/components/catalogue/CatalogueFilters.jsx
// Search bar (Enter or the button) + 4 drop-down filters (immediate).
// The drop-down values come from the API: only what really exists in
// the catalogue is offered, with the number of subjects.
// =====================================================

import { useId, useState } from "react";
import { Search, X } from "lucide-react";
import Button from "../ui/Button.jsx";
import SelectField from "../ui/SelectField.jsx";
import { SEARCH_MAX_LENGTH, SORT_OPTIONS } from "../../config/catalogue.js";

export default function CatalogueFilters({ params, filters, hasFilters, onChange, onReset }) {
  const searchId = useId();

  // The text box follows the address (Back button, reset...). This "adjust
  // state while rendering" pattern is the one recommended by React.
  const [text, setText] = useState(params.q);
  const [lastQ, setLastQ] = useState(params.q);
  if (params.q !== lastQ) {
    setLastQ(params.q);
    setText(params.q);
  }

  function handleSubmit(event) {
    event.preventDefault();
    onChange({ q: text.trim().slice(0, SEARCH_MAX_LENGTH) });
  }

  const domainOptions = [
    { value: "", label: "Tous les domaines" },
    ...(filters?.domains ?? []).map(({ value, count }) => ({ value, label: `${value} (${count})` })),
  ];
  const technologyOptions = [
    { value: "", label: "Toutes les technologies" },
    ...(filters?.technologies ?? []).map(({ value, count }) => ({ value, label: `${value} (${count})` })),
  ];
  const teacherOptions = [
    { value: "", label: "Tous les enseignants" },
    ...(filters?.teachers ?? []).map(({ id, name, count }) => ({ value: id, label: `${name} (${count})` })),
  ];

  return (
    <form
      className="card filters"
      role="search"
      aria-label="Rechercher des sujets"
      onSubmit={handleSubmit}
    >
      <div className="search-bar">
        <div className="search-bar__field">
          <label htmlFor={searchId} className="sr-only">Rechercher un sujet</label>
          <Search size={18} aria-hidden="true" />
          <input
            id={searchId}
            className="field__input"
            type="search"
            value={text}
            maxLength={SEARCH_MAX_LENGTH}
            placeholder="Titre, domaine, technologie ou enseignant…"
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <Button type="submit" icon={Search}>Rechercher</Button>
      </div>

      <div className="filters__grid">
        <SelectField
          label="Domaine"
          options={domainOptions}
          value={params.domain}
          onChange={(event) => onChange({ domain: event.target.value })}
        />
        <SelectField
          label="Technologie"
          options={technologyOptions}
          value={params.technology}
          onChange={(event) => onChange({ technology: event.target.value })}
        />
        <SelectField
          label="Enseignant"
          options={teacherOptions}
          value={params.teacher}
          onChange={(event) => onChange({ teacher: event.target.value })}
        />
        <SelectField
          label="Trier par"
          options={SORT_OPTIONS}
          value={params.sort}
          onChange={(event) => onChange({ sort: event.target.value })}
        />
      </div>

      {hasFilters && (
        <div className="filters__footer">
          <Button variant="ghost" size="sm" icon={X} onClick={onReset}>
            Réinitialiser les filtres
          </Button>
        </div>
      )}
    </form>
  );
}
