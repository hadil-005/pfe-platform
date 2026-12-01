// =====================================================
// frontend/src/components/subjects/SubjectForm.jsx
// The subject form, used to create AND to edit.
// Fields follow the specification sheet: title, description, problem,
// objectives, technologies, prerequisites, constraints, student count.
// =====================================================

import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Save } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import SelectField from "../ui/SelectField.jsx";
import TagInput from "../ui/TagInput.jsx";
import TextAreaField from "../ui/TextAreaField.jsx";
import TextField from "../ui/TextField.jsx";
import { SUBJECT_DOMAINS, SUBJECT_LIMITS as LIMITS } from "../../config/subjects.js";
import { toPayload, validateSubject } from "../../utils/subjectValidation.js";


// ---------- CONFIGURATION ----------
const STUDENT_COUNT_OPTIONS = Array.from(
  { length: LIMITS.maxStudents.max - LIMITS.maxStudents.min + 1 },
  (_, index) => {
    const value = String(LIMITS.maxStudents.min + index);
    return { value, label: value === "1" ? "1 étudiant (monôme)" : `${value} étudiants` };
  }
);

const DOMAIN_OPTIONS = [
  { value: "", label: "Choisir un domaine…" },
  ...SUBJECT_DOMAINS.map((domain) => ({ value: domain, label: domain })),
];

// -----------------------------------

export default function SubjectForm({
  initialValues, submitLabel, submitting, serverError, cancelTo, onSubmit,
}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const formRef = useRef(null);

  const setField = (field, value) => setValues((current) => ({ ...current, [field]: value }));
  const bind = (field) => ({
    value: values[field],
    error: errors[field],
    onChange: (event) => setField(field, event.target.value),
  });

  function handleSubmit(event) {
    event.preventDefault();
    const found = validateSubject(values);
    setErrors(found);

    if (Object.keys(found).length > 0) {
      // Put the keyboard focus on the first invalid field
      requestAnimationFrame(() => {
        formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    onSubmit(toPayload(values));
  }

  return (
    <form ref={formRef} className="stack" onSubmit={handleSubmit} noValidate>
      {serverError && <Alert tone="error">{serverError}</Alert>}

      <Card title="Présentation du projet">
        <div className="form-section">
          <TextField
            label="Titre du projet"
            maxLength={LIMITS.title.max}
            {...bind("title")}
          />
          <SelectField
            label="Domaine"
            options={DOMAIN_OPTIONS}
            {...bind("domain")}
          />
          <TextAreaField
            label="Description détaillée"
            maxLength={LIMITS.description.max}
            hint="Décrivez le contexte et le contenu du projet."
            {...bind("description")}
          />
          <TextAreaField
            label="Problématique à résoudre"
            maxLength={LIMITS.problem.max}
            {...bind("problem")}
          />
          <TextAreaField
            label="Objectifs et résultats attendus"
            maxLength={LIMITS.objectives.max}
            {...bind("objectives")}
          />
        </div>
      </Card>

      <Card title="Aspects techniques">
        <div className="form-section">
          <TagInput
            label="Technologies, outils ou méthodes"
            tags={values.technologies}
            onChange={(tags) => setField("technologies", tags)}
            max={LIMITS.technologiesCount.max}
            maxLength={LIMITS.technologyName.max}
            placeholder="Ex. : Python, puis Entrée"
            hint="Appuyez sur Entrée ou tapez une virgule pour ajouter chaque élément."
            error={errors.technologies}
          />
          <TextAreaField
            label="Compétences préalables souhaitées (facultatif)"
            maxLength={LIMITS.optionalText.max}
            {...bind("prerequisites")}
          />
        </div>
      </Card>

      <Card title="Encadrement">
        <div className="form-section">
          <TextAreaField
            label="Conditions particulières ou contraintes (facultatif)"
            maxLength={LIMITS.optionalText.max}
            {...bind("constraints")}
          />
          <SelectField
            label="Nombre d'étudiants pouvant être affectés"
            options={STUDENT_COUNT_OPTIONS}
            {...bind("maxStudents")}
          />
        </div>
      </Card>

      <div className="form-actions">
        <Button as={Link} to={cancelTo} variant="secondary">Annuler</Button>
        <Button type="submit" icon={Save} disabled={submitting}>
          {submitting ? "Enregistrement…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}