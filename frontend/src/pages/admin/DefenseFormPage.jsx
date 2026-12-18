// =====================================================
// frontend/src/pages/admin/DefenseFormPage.jsx
// Loads what the form needs (resources, schedulable students or the
// defense to edit), warns about what is missing, then shows the form.
// =====================================================

import { useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import DefenseForm from "../../components/defenses/DefenseForm.jsx";
import { getAdminDefense, getDefenseResources, listSchedulable } from "../../api/defenses.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { ADMIN_DEFENSE_ROUTES } from "../../config/defenses.js";
import { JURY_SIZE } from "../../config/resources.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

export default function DefenseFormPage({ mode }) {
  const isEdit = mode === "edit";
  usePageTitle(isEdit ? "Modifier une soutenance" : "Programmer une soutenance");
  const { id } = useParams();

  const fetchResources = getDefenseResources;
  const fetchSchedulable = useCallback(
    (signal) => (isEdit ? Promise.resolve({ items: [] }) : listSchedulable(signal)),
    [isEdit]
  );
  const fetchDefense = useCallback(
    (signal) => (isEdit ? getAdminDefense(id, signal) : Promise.resolve({ defense: null })),
    [isEdit, id]
  );
  const resources = useApiQuery(fetchResources);
  const schedulable = useApiQuery(fetchSchedulable);
  const defenseQuery = useApiQuery(fetchDefense);

  const title = isEdit ? "Modifier une soutenance" : "Programmer une soutenance";
  const failed = resources.error ?? schedulable.error ?? defenseQuery.error;
  const ready = resources.data && schedulable.data && defenseQuery.data;

  if (failed) {
    const notFound = failed.status === 404;
    return (
      <>
        <PageHeader title={title} />
        <Alert tone="error">{notFound ? "Cette soutenance n'existe pas." : toFrenchMessage(failed)}</Alert>
        <div style={{ marginTop: "1rem" }}>
          <Button as={Link} to={ADMIN_DEFENSE_ROUTES.list} variant="secondary">Retour au planning</Button>
        </div>
      </>
    );
  }
  if (!ready) return <div className="page-loading"><Spinner /></div>;

  const defense = defenseQuery.data.defense;

  // A defense that cannot be modified anymore
  if (isEdit && !defense.canModify) {
    return (
      <>
        <PageHeader title={title} />
        <Alert tone="info">Seule une soutenance programmée peut être modifiée.</Alert>
        <div style={{ marginTop: "1rem" }}>
          <Button as={Link} to={ADMIN_DEFENSE_ROUTES.list} variant="secondary">Retour au planning</Button>
        </div>
      </>
    );
  }

  const { rooms, timeSlots, juryTeachers } = resources.data;
  const missing = [];
  if (rooms.length === 0) missing.push("aucune salle active");
  if (timeSlots.length === 0) missing.push("aucun créneau horaire actif");
  if (juryTeachers.length < JURY_SIZE) missing.push(`moins de ${JURY_SIZE} enseignants éligibles aux jurys`);

  return (
    <>
      <PageHeader
        title={title}
        subtitle={isEdit ? `${defense.student?.name} — ${defense.subject}` : "Choisissez l'étudiant, le lieu, l'horaire et le jury."}
      />

      <div className="stack">
        {missing.length > 0 && (
          <Alert tone="warning">
            Impossible de programmer pour le moment : {missing.join(", ")}. Complétez la page{" "}
            <Link to="/admin/ressources">Salles et jurys</Link>.
          </Alert>
        )}
        {!isEdit && schedulable.data.items.length === 0 && (
          <Alert tone="info">
            Aucun étudiant n'est prêt à être programmé : il faut un étudiant affecté, avec ses 3 documents
            déposés, et sans soutenance. Consultez la page <Link to="/admin/dossiers">Dossiers</Link>.
          </Alert>
        )}

        {missing.length === 0 && (isEdit || schedulable.data.items.length > 0) && (
          <DefenseForm
            key={defense?.id ?? "new"}
            mode={mode}
            defense={defense}
            schedulable={schedulable.data.items}
            resources={resources.data}
          />
        )}
      </div>
    </>
  );
}