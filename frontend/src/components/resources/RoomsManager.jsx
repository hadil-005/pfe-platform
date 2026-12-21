// =====================================================
// frontend/src/components/resources/RoomsManager.jsx
// Defense rooms: add, edit, activate / deactivate, delete.
// The same form serves for adding and editing (the "key" resets it).
// A room used by a defense cannot be deleted (the backend refuses too).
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
  createRoom, deleteRoom, listRooms, updateRoom,
} from "../../api/adminResources.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { LIMITS } from "../../config/resources.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";

function RoomForm({ room, onSaved, onCancel }) {
  const [name, setName] = useState(room?.name ?? "");
  const [building, setBuilding] = useState(room?.building ?? "");
  const [capacity, setCapacity] = useState(room?.capacity ? String(room.capacity) : "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    const cleanName = name.trim();
    if (cleanName.length < LIMITS.roomName.min || cleanName.length > LIMITS.roomName.max) {
      found.name = `Le nom doit contenir entre ${LIMITS.roomName.min} et ${LIMITS.roomName.max} caractères.`;
    }
    if (building.trim().length > LIMITS.building.max) found.building = `${LIMITS.building.max} caractères maximum.`;
    if (capacity) {
      const value = Number(capacity);
      if (!Number.isInteger(value) || value < LIMITS.capacity.min || value > LIMITS.capacity.max) {
        found.capacity = `Entre ${LIMITS.capacity.min} et ${LIMITS.capacity.max} places.`;
      }
    }
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      if (room) {
        await updateRoom(room.id, {
          name: cleanName, building: building.trim(), capacity: capacity ? Number(capacity) : null,
        });
        onSaved(`La salle « ${cleanName} » a été modifiée.`);
      } else {
        await createRoom({
          name: cleanName,
          ...(building.trim() ? { building: building.trim() } : {}),
          ...(capacity ? { capacity: Number(capacity) } : {}),
        });
        onSaved(`La salle « ${cleanName} » a été ajoutée.`);
      }
    } catch (caught) {
      setFormError(toFrenchMessage(caught));
      setBusy(false);
    }
  }

  return (
    <Card title={room ? "Modifier la salle" : "Ajouter une salle"}>
      <form className="form" onSubmit={handleSubmit} noValidate>
        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="inline-form-grid">
          <TextField label="Nom de la salle" value={name} maxLength={LIMITS.roomName.max}
            onChange={(event) => setName(event.target.value)} error={errors.name} />
          <TextField label="Bâtiment (facultatif)" value={building} maxLength={LIMITS.building.max}
            onChange={(event) => setBuilding(event.target.value)} error={errors.building} />
          <TextField label="Capacité (facultatif)" type="number" min={LIMITS.capacity.min}
            max={LIMITS.capacity.max} value={capacity}
            onChange={(event) => setCapacity(event.target.value)} error={errors.capacity} />
        </div>
        <div className="form-actions">
          {room && <Button variant="secondary" onClick={onCancel} disabled={busy}>Annuler</Button>}
          <Button type="submit" icon={room ? Save : Plus} disabled={busy}>
            {busy ? "Enregistrement…" : room ? "Enregistrer" : "Ajouter la salle"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function RoomsManager() {
  const { data, error, loading, reload } = useApiQuery(listRooms);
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

  async function toggleActive(room) {
    setNotice("");
    setActionError("");
    try {
      await updateRoom(room.id, { isActive: !room.isActive });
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
      await deleteRoom(pendingDelete.id);
      setNotice(`La salle « ${pendingDelete.name} » a été supprimée.`);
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

      <RoomForm key={editing?.id ?? "new"} room={editing} onSaved={handleSaved} onCancel={() => setEditing(null)} />

      {data.items.length === 0 ? (
        <EmptyState title="Aucune salle" text="Ajoutez les salles où les soutenances pourront avoir lieu." />
      ) : (
        <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
          <table className="table">
            <caption className="sr-only">Salles de soutenance</caption>
            <thead>
              <tr>
                <th scope="col">Salle</th>
                <th scope="col">Bâtiment</th>
                <th scope="col">Capacité</th>
                <th scope="col">État</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((room) => (
                <tr key={room.id}>
                  <td><strong>{room.name}</strong></td>
                  <td>{room.building || "—"}</td>
                  <td>{room.capacity ?? "—"}</td>
                  <td>
                    <Badge tone={room.isActive ? "success" : "neutral"}>{room.isActive ? "Active" : "Désactivée"}</Badge>
                    {room.inUse && <div className="text-muted">Utilisée par des soutenances</div>}
                  </td>
                  <td className="table__actions">
                    <div className="cell-actions">
                      <Button variant="secondary" size="sm" onClick={() => setEditing(room)}>Modifier</Button>
                      <Button variant="secondary" size="sm" onClick={() => toggleActive(room)}>
                        {room.isActive ? "Désactiver" : "Activer"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={room.inUse}
                        title={room.inUse ? "Utilisée par des soutenances : désactivez-la" : undefined}
                        onClick={() => setPendingDelete(room)}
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
        title="Supprimer cette salle ?"
        confirmLabel="Supprimer"
        onConfirm={confirmDelete}
        onCancel={() => { if (!deleting) setPendingDelete(null); }}
      >
        <p>La salle « {pendingDelete?.name} » sera supprimée définitivement.</p>
      </ConfirmDialog>
    </div>
  );
}