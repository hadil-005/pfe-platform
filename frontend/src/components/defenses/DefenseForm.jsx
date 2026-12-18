// =====================================================
// frontend/src/components/defenses/DefenseForm.jsx
// Scheduling (mode "create") and modification (mode "edit") of a defense.
// Once a date and a time slot are chosen, the form asks the server what is
// already taken and greys out those rooms and teachers. This is only a
// help: the server checks everything again, and answers with the list of
// conflicts if something changed in the meantime.
// =====================================================

import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Save } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import SelectField from "../ui/SelectField.jsx";
import TextAreaField from "../ui/TextAreaField.jsx";
import TextField from "../ui/TextField.jsx";
import ConflictList from "./ConflictList.jsx";
import { getDefenseAvailability, scheduleDefense, updateDefense } from "../../api/defenses.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { ADMIN_DEFENSE_ROUTES, NOTES_MAX_LENGTH } from "../../config/defenses.js";
import { JURY_SIZE } from "../../config/resources.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";

const PLACEHOLDER = { value: "", label: "Choisir…" };

export default function DefenseForm({ mode, defense, schedulable, resources }) {
  const navigate = useNavigate();
  const isEdit = mode === "edit";

  const [assignmentId, setAssignmentId] = useState("");
  const [date, setDate] = useState(defense?.date ?? "");
  const [slotId, setSlotId] = useState(defense?.timeSlot?.id ?? "");
  const [roomId, setRoomId] = useState(defense?.room?.id ?? "");
  const [juryIds, setJuryIds] = useState(
    defense ? defense.jury.map((member) => member.teacherId) : Array(JURY_SIZE).fill("")
  );
  const [presidentId, setPresidentId] = useState(
    defense?.jury.find((member) => member.role === "president")?.teacherId ?? ""
  );
  const [notes, setNotes] = useState(defense?.adminNotes ?? "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [conflicts, setConflicts] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // ----- What is already taken at this date (help only) -----
  const fetchAvailability = useCallback(
    (signal) =>
      date
        ? getDefenseAvailability({ date, exclude: defense?.id }, signal)
        : Promise.resolve({ slots: [] }),
    [date, defense?.id]
  );
  const availability = useApiQuery(fetchAvailability, { keepPrevious: true });
  const taken = useMemo(
    () => availability.data?.slots.find((slot) => slot.timeSlotId === slotId) ?? { roomIds: [], teacherIds: [] },
    [availability.data, slotId]
  );

  // ----- Choices (the current values stay selectable when editing, even if no longer active) -----
  const slots = useMemo(() => {
    const list = [...resources.timeSlots];
    if (defense?.timeSlot && !list.some((slot) => slot.id === defense.timeSlot.id)) list.push(defense.timeSlot);
    return list.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [resources.timeSlots, defense]);

  const rooms = useMemo(() => {
    const list = [...resources.rooms];
    if (defense?.room && !list.some((room) => room.id === defense.room.id)) list.push(defense.room);
    return list;
  }, [resources.rooms, defense]);

  const teachers = useMemo(() => {
    const list = [...resources.juryTeachers];
    for (const member of defense?.jury ?? []) {
      if (!list.some((teacher) => teacher.id === member.teacherId)) {
        list.push({ id: member.teacherId, name: member.name, canBePresident: member.role === "president" });
      }
    }
    return list;
  }, [resources.juryTeachers, defense]);

  const selectedStudent = schedulable.find((item) => item.assignmentId === assignmentId);
  const supervisorId = selectedStudent?.supervisor.id;
  const supervisorBusy = Boolean(supervisorId && taken.teacherIds.includes(supervisorId));

  const roomOptions = [
    PLACEHOLDER,
    ...rooms.map((room) => ({
      value: room.id,
      label: `${room.name}${room.building ? ` (${room.building})` : ""}${taken.roomIds.includes(room.id) ? " — occupée" : ""}`,
      disabled: taken.roomIds.includes(room.id) && room.id !== roomId,
    })),
  ];
  const slotOptions = [
    PLACEHOLDER,
    ...slots.map((slot) => ({ value: slot.id, label: `${slot.label} (${slot.startTime} – ${slot.endTime})` })),
  ];
  const juryOptions = (position) => [
    PLACEHOLDER,
    ...teachers.map((teacher) => {
      const busy = taken.teacherIds.includes(teacher.id);
      const alreadyChosen = juryIds.some((id, index) => id === teacher.id && index !== position);
      return {
        value: teacher.id,
        label: `${teacher.name}${busy ? " — indisponible" : ""}${alreadyChosen ? " — déjà choisi" : ""}`,
        disabled: (busy || alreadyChosen) && teacher.id !== juryIds[position],
      };
    }),
  ];
  const presidentOptions = [
    PLACEHOLDER,
    ...juryIds
      .map((id) => teachers.find((teacher) => teacher.id === id))
      .filter((teacher) => teacher?.canBePresident)
      .map((teacher) => ({ value: teacher.id, label: teacher.name })),
  ];

  function changeJuryMember(position, value) {
    const next = [...juryIds];
    next[position] = value;
    setJuryIds(next);
    if (presidentId && !next.includes(presidentId)) setPresidentId("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (!isEdit && !assignmentId) found.assignmentId = "Choisissez l'étudiant.";
    if (!date) found.date = "Choisissez la date de la soutenance.";
    if (!slotId) found.slotId = "Choisissez le créneau horaire.";
    if (!roomId) found.roomId = "Choisissez la salle.";
    if (juryIds.some((id) => !id)) found.jury = `Choisissez les ${JURY_SIZE} membres du jury.`;
    else if (new Set(juryIds).size !== JURY_SIZE) found.jury = `Les ${JURY_SIZE} membres du jury doivent être différents.`;
    if (!presidentId) found.presidentId = "Choisissez le président du jury.";
    if (notes.length > NOTES_MAX_LENGTH) found.notes = `${NOTES_MAX_LENGTH} caractères maximum.`;
    setErrors(found);
    setFormError("");
    setConflicts(null);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      if (isEdit) {
        await updateDefense(defense.id, {
          date, timeSlotId: slotId, roomId, jury: juryIds, presidentId, adminNotes: notes.trim(),
        });
      } else {
        await scheduleDefense({
          assignmentId, date, timeSlotId: slotId, roomId, jury: juryIds, presidentId,
          ...(notes.trim() ? { adminNotes: notes.trim() } : {}),
        });
      }
      navigate(ADMIN_DEFENSE_ROUTES.list, {
        state: { notice: isEdit ? "La soutenance a été modifiée." : "La soutenance a été programmée." },
      });
    } catch (caught) {
      setFormError(toFrenchMessage(caught));
      setConflicts(Array.isArray(caught.details) ? caught.details : null);
      availability.reload(); // show what is taken NOW
      setSubmitting(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      {formError && <Alert tone="error">{formError}</Alert>}
      <ConflictList details={conflicts} />

      <Card title="Étudiant">
        {isEdit ? (
          <>
            <p><strong>{defense.student?.name}</strong> · N° {defense.student?.studentNumber}</p>
            <p className="text-muted">{defense.subject} — encadrant : {defense.supervisor}</p>
          </>
        ) : (
          <SelectField
            label="Étudiant dont le dossier est complet"
            options={[
              PLACEHOLDER,
              ...schedulable.map((item) => ({
                value: item.assignmentId,
                label: `${item.student.name} (N° ${item.student.studentNumber}) — ${item.subject}`,
              })),
            ]}
            value={assignmentId}
            onChange={(event) => setAssignmentId(event.target.value)}
            error={errors.assignmentId}
            hint="Seuls les étudiants dont les 3 documents sont déposés et qui n'ont pas encore de soutenance sont proposés."
          />
        )}
      </Card>

      <Card title="Date, horaire et lieu">
        <div className="inline-form-grid">
          <TextField
            label="Date"
            type="date"
            min={isEdit ? undefined : today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
            error={errors.date}
          />
          <SelectField
            label="Créneau horaire"
            options={slotOptions}
            value={slotId}
            onChange={(event) => setSlotId(event.target.value)}
            error={errors.slotId}
          />
          <SelectField
            label="Salle"
            options={roomOptions}
            value={roomId}
            onChange={(event) => setRoomId(event.target.value)}
            error={errors.roomId}
            hint={date && slotId ? "Les salles déjà occupées à ce créneau sont grisées." : "Choisissez d'abord la date et le créneau."}
          />
        </div>
        {supervisorBusy && (
          <Alert tone="warning">
            L'encadrant de cet étudiant est déjà pris à ce créneau. Choisissez un autre créneau ou une autre date.
          </Alert>
        )}
      </Card>

      <Card title="Jury">
        <div className="inline-form-grid">
          {juryIds.map((id, position) => (
            <SelectField
              key={position}
              label={`Membre du jury ${position + 1}`}
              options={juryOptions(position)}
              value={id}
              onChange={(event) => changeJuryMember(position, event.target.value)}
            />
          ))}
        </div>
        {errors.jury && <p className="field__error">{errors.jury}</p>}
        <SelectField
          label="Président du jury"
          options={presidentOptions}
          value={presidentId}
          onChange={(event) => setPresidentId(event.target.value)}
          error={errors.presidentId}
          hint="Le président est choisi parmi les membres autorisés à présider."
        />
      </Card>

      <Card title="Observations administratives (facultatif)">
        <TextAreaField
          label="Remarques"
          maxLength={NOTES_MAX_LENGTH}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          error={errors.notes}
          hint="Visibles par l'administration uniquement."
        />
      </Card>

      <div className="form-actions">
        <Button as={Link} to={ADMIN_DEFENSE_ROUTES.list} variant="secondary">Annuler</Button>
        <Button type="submit" icon={Save} disabled={submitting}>
          {submitting ? "Enregistrement…" : isEdit ? "Enregistrer les modifications" : "Programmer la soutenance"}
        </Button>
      </div>
    </form>
  );
}