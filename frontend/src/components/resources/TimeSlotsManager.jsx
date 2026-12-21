// =====================================================
// frontend/src/components/resources/TimeSlotsManager.jsx
// Defense time slots: add, edit, activate / deactivate, delete.
// Slots cannot overlap, and the hours of a slot used by a defense cannot
// change (the backend enforces both; the form only explains it).
// =====================================================

import { useState } from "react";
import { Plus, Save } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import ConfirmDialog from "../ui/ConfirmDialog.jsx";
import EmptyState from "../ui/EmptyState.jsx";
import Spinner from "../ui/Spinner.jsx";
import TextField from "../ui/TextField.jsx";
import {
  createTimeSlot, deleteTimeSlot, listTimeSlots, updateTimeSlot,
} from "../../api/adminResources.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { LIMITS, TIME_PATTERN } from "../../config/resources.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";

function SlotForm({ slot, onSaved, onCancel }) {
  const [label, setLabel] = useState(slot?.label ?? "");
  const [startTime, setStartTime] = useState(slot?.startTime ?? "");
  const [endTime, setEndTime] = useState(slot?.endTime ?? "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const hoursLocked = Boolean(slot?.inUse);

  async function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    const cleanLabel = label.trim();
    if (cleanLabel.length < LIMITS.slotLabel.min || cleanLabel.length > LIMITS.slotLabel.max) {
      found.label = `Le libellé doit contenir entre ${LIMITS.slotLabel.min} et ${LIMITS.slotLabel.max} caractères.`;
    }
    if (!TIME_PATTERN.test(startTime)) found.startTime = "Choisissez une heure de début.";
    if (!TIME_PATTERN.test(endTime)) found.endTime = "Choisissez une heure de fin.";
    if (!found.startTime && !found.endTime && endTime <= startTime) {
      found.endTime = "L'heure de fin doit être après l'heure de début.";
    }
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      if (slot) {
        // A slot used by a defense keeps its hours: only the label is sent
        await updateTimeSlot(slot.id, hoursLocked ? { label: cleanLabel } : { label: cleanLabel, startTime, endTime });
        onSaved(`Le créneau « ${cleanLabel} » a été modifié.`);
      } else {
        await createTimeSlot({ label: cleanLabel, startTime, endTime });
        onSaved(`Le créneau « ${cleanLabel} » a été ajouté.`);
      }
    } catch (caught) {
      setFormError(toFrenchMessage(caught));
      setBusy(false);
    }
  }

  return (
    <Card title={slot ? "Modifier le créneau" : "Ajouter un créneau"}>
      <form className="form" onSubmit={handleSubmit} noValidate>
        {formError && <Alert tone="error">{formError}</Alert>}
        {hoursLocked && (
          <Alert tone="info">
            Ce créneau est utilisé par des soutenances : ses horaires ne peuvent plus être modifiés
            (créez un nouveau créneau si nécessaire).
          </Alert>
        )}
        <div className="inline-form-grid">
          <TextField label="Libellé" value={label} maxLength={LIMITS.slotLabel.max}
            onChange={(event) => setLabel(event.target.value)} error={errors.label} />
          <TextField label="Début" type="time" value={startTime} disabled={hoursLocked}
            onChange={(event) => setStartTime(event.target.value)} error={errors.startTime} />
          <TextField label="Fin" type="time" value={endTime} disabled={hoursLocked}
            onChange={(event) => setEndTime(event.target.value)} error={errors.endTime} />
        </div>
        <div className="form-actions">
          {slot && <Button variant="secondary" onClick={onCancel} disabled={busy}>Annuler</Button>}
          <Button type="submit" icon={slot ? Save : Plus} disabled={busy}>
            {busy ? "Enregistrement…" : slot ? "Enregistrer" : "Ajouter le créneau"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function TimeSlotsManager() {
  const { data, error, loading, reload } = useApiQuery(listTimeSlots);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  function handleSaved(message) {
    setNotice(message);
    setActionError("");
    setEditing(null);
    reload();
  }

  async function toggleActive(slot) {
    setNotice("");
    setActionError("");
    try {
      await updateTimeSlot(slot.id, { isActive: !slot.isActive });
      reload();
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    setNotice("");
    setActionError("");
    try {
      await deleteTimeSlot(pendingDelete.id);
      setNotice(`Le créneau « ${pendingDelete.label} » a été supprimé.`);
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      setDeleting(false);
      setPendingDelete(null);
      reload();
    }
  }

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  return (
    <div className="stack">
      {notice && <Alert tone="success">{notice}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}

      <SlotForm key={editing?.id ?? "new"} slot={editing} onSaved={handleSaved} onCancel={() => setEditing(null)} />

      {data.items.length === 0 ? (
        <EmptyState title="Aucun créneau" text="Ajoutez les créneaux horaires disponibles pour les soutenances." />
      ) : (
        <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
          <table className="table">
            <caption className="sr-only">Créneaux horaires de soutenance</caption>
            <thead>
              <tr>
                <th scope="col">Libellé</th>
                <th scope="col">Horaire</th>
                <th scope="col">État</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((slot) => (
                <tr key={slot.id}>
                  <td><strong>{slot.label}</strong></td>
                  <td>{slot.startTime} – {slot.endTime}</td>
                  <td>
                    <Badge tone={slot.isActive ? "success" : "neutral"}>{slot.isActive ? "Actif" : "Désactivé"}</Badge>
                    {slot.inUse && <div className="text-muted">Utilisé par des soutenances</div>}
                  </td>
                  <td className="table__actions">
                    <div className="cell-actions">
                      <Button variant="secondary" size="sm" onClick={() => setEditing(slot)}>Modifier</Button>
                      <Button variant="secondary" size="sm" onClick={() => toggleActive(slot)}>
                        {slot.isActive ? "Désactiver" : "Activer"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={slot.inUse}
                        title={slot.inUse ? "Utilisé par des soutenances : désactivez-le" : undefined}
                        onClick={() => setPendingDelete(slot)}
                      >
                        Supprimer
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        busy={deleting}
        tone="danger"
        title="Supprimer ce créneau ?"
        confirmLabel="Supprimer"
        onConfirm={confirmDelete}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
      >
        <p>Le créneau « {pendingDelete?.label} » ({pendingDelete?.startTime} – {pendingDelete?.endTime}) sera supprimé définitivement.</p>
      </ConfirmDialog>
    </div>
  );
}