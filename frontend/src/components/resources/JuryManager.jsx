// =====================================================
// frontend/src/components/resources/JuryManager.jsx
// Which teachers may sit on a jury, and which may be president.
// Each box saves immediately. A president must be a member (the
// "président" box is disabled otherwise; the backend enforces it too).
// =====================================================

import { useState } from "react";
import Alert from "../ui/Alert.jsx";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import Spinner from "../ui/Spinner.jsx";
import { listJuryTeachers, updateJuryEligibility } from "../../api/adminResources.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { JURY_SIZE } from "../../config/resources.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";

export default function JuryManager() {
  const { data, error, loading, reload } = useApiQuery(listJuryTeachers);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");

  async function change(teacher, changes) {
    setBusyId(teacher.id);
    setActionError("");
    try {
      await updateJuryEligibility(teacher.id, changes);
      reload();
    } catch (caught) {
      setActionError(toFrenchMessage(caught));
    } finally {
      setBusyId("");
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

  const members = data.items.filter((teacher) => teacher.canBeJuryMember).length;
  const presidents = data.items.filter((teacher) => teacher.canBeJuryPresident).length;

  return (
    <div className="stack">
      {actionError && <Alert tone="error">{actionError}</Alert>}

      <Card title="Composition des jurys">
        <p className="text-muted">
          Un jury est composé de {JURY_SIZE} enseignants dont un président. Seuls les enseignants cochés
          ci-dessous pourront être désignés lors de la programmation d'une soutenance.
        </p>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <Badge tone={members >= JURY_SIZE ? "success" : "warning"}>{members} membre{members > 1 ? "s" : ""} éligible{members > 1 ? "s" : ""}</Badge>
          <Badge tone={presidents >= 1 ? "success" : "warning"}>{presidents} président{presidents > 1 ? "s" : ""} possible{presidents > 1 ? "s" : ""}</Badge>
        </div>
        {members < JURY_SIZE && (
          <Alert tone="warning">
            Il faut au moins {JURY_SIZE} enseignants éligibles comme membres pour pouvoir composer un jury.
          </Alert>
        )}
        {presidents < 1 && (
          <Alert tone="warning">Il faut au moins un enseignant autorisé à présider un jury.</Alert>
        )}
      </Card>

      <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
        <table className="table">
          <caption className="sr-only">Éligibilité des enseignants aux jurys</caption>
          <thead>
            <tr>
              <th scope="col">Enseignant</th>
              <th scope="col">Département</th>
              <th scope="col">Membre de jury</th>
              <th scope="col">Président de jury</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((teacher) => (
              <tr key={teacher.id}>
                <td>
                  <strong>{teacher.name}</strong>
                  <div className="text-muted">{teacher.grade || "—"} · N° {teacher.teacherNumber}</div>
                </td>
                <td>{teacher.department}</td>
                <td>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={teacher.canBeJuryMember}
                      disabled={busyId === teacher.id}
                      aria-label={`Membre de jury : ${teacher.name}`}
                      onChange={(event) => change(teacher, { canBeJuryMember: event.target.checked })}
                    />
                    <span>{teacher.canBeJuryMember ? "Oui" : "Non"}</span>
                  </label>
                </td>
                <td>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={teacher.canBeJuryPresident}
                      disabled={busyId === teacher.id || !teacher.canBeJuryMember}
                      aria-label={`Président de jury : ${teacher.name}`}
                      onChange={(event) => change(teacher, { canBeJuryPresident: event.target.checked })}
                    />
                    <span>{teacher.canBeJuryPresident ? "Oui" : "Non"}</span>
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}