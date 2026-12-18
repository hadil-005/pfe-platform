// =====================================================
// frontend/src/pages/teacher/TeacherDefensesPage.jsx
// "Soutenances": the defenses the teacher takes part in, with his role(s).
// =====================================================

import { CalendarDays } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import DefenseStatusBadge from "../../components/defenses/DefenseStatusBadge.jsx";
import JuryList from "../../components/defenses/JuryList.jsx";
import { listTeacherDefenses } from "../../api/defenses.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { TEACHER_ROLE_LABELS } from "../../config/defenses.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDayText } from "../../utils/format.js";

function DefenseCard({ defense }) {
  return (
    <Card>
      <div className="defense-card">
        <div className="subject-card__head">
          <div className="defense-card__when">
            <span className="defense-card__date">{formatDayText(defense.date)}</span>
            <strong>{defense.timeSlot?.startTime} – {defense.timeSlot?.endTime}</strong>
            <span>
              {defense.room?.name}
              {defense.room?.building ? ` (${defense.room.building})` : ""}
            </span>
          </div>
          <DefenseStatusBadge status={defense.status} />
        </div>

        <div className="defense-card__roles">
          {defense.roles.map((role) => (
            <Badge key={role} tone={role === "president" ? "primary" : "neutral"}>
              {TEACHER_ROLE_LABELS[role] ?? role}
            </Badge>
          ))}
        </div>

        <p>
          <strong>{defense.student?.name}</strong>
          <span className="text-muted"> · N° {defense.student?.studentNumber}</span>
        </p>
        <p className="text-muted">{defense.subject} — encadrant : {defense.supervisor}</p>
        <JuryList jury={defense.jury} />
      </div>
    </Card>
  );
}

export default function TeacherDefensesPage() {
  usePageTitle("Soutenances");
  const { data, error, loading, reload } = useApiQuery(listTeacherDefenses);

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <PageHeader title="Soutenances" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  // Sorted by the server; "upcoming" = today or later
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = data.items.filter((defense) => defense.date >= today);
  const past = data.items.filter((defense) => defense.date < today);

  return (
    <>
      <PageHeader
        title="Soutenances"
        subtitle="Les soutenances de vos étudiants et celles où vous siégez dans le jury."
      />

      {data.items.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Aucune soutenance pour le moment"
          text="Elles apparaîtront ici dès que l'administration en aura programmé une qui vous concerne. Vous serez aussi prévenu(e) par une notification."
        />
      ) : (
        <div className="stack">
          {upcoming.length > 0 && <h2>À venir</h2>}
          {upcoming.map((defense) => <DefenseCard key={defense.id} defense={defense} />)}
          {past.length > 0 && <h2>Passées</h2>}
          {past.map((defense) => <DefenseCard key={defense.id} defense={defense} />)}
        </div>
      )}
    </>
  );
}