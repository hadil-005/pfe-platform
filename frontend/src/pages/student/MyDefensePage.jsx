// =====================================================
// frontend/src/pages/student/MyDefensePage.jsx
// "Ma soutenance": date, time, place and jury (no administrative notes:
// the server does not even send them).
// =====================================================

import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import DefenseStatusBadge from "../../components/defenses/DefenseStatusBadge.jsx";
import JuryList from "../../components/defenses/JuryList.jsx";
import { getMyDefense } from "../../api/defenses.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { STUDENT_PAGES } from "../../config/applications.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDayText } from "../../utils/format.js";

export default function MyDefensePage() {
  usePageTitle("Ma soutenance");
  const { data, error, loading, reload } = useApiQuery(getMyDefense);

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;
  if (error) {
    return (
      <>
        <PageHeader title="Ma soutenance" />
        <Alert tone="error">{toFrenchMessage(error)}</Alert>
        <div style={{ marginTop: "1rem" }}><Button onClick={reload}>Réessayer</Button></div>
      </>
    );
  }

  const { defense } = data;

  if (!defense) {
    return (
      <>
        <PageHeader title="Ma soutenance" />
        <EmptyState
          icon={CalendarDays}
          title="Votre soutenance n'est pas encore programmée"
          text="L'administration programme la soutenance lorsque votre dossier contient les trois documents obligatoires. Vous serez prévenu(e) dès que la date sera fixée."
          action={<Button as={Link} to={STUDENT_PAGES.documents}>Voir mes documents</Button>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Ma soutenance"
        subtitle={defense.subject}
        actions={<DefenseStatusBadge status={defense.status} />}
      />
      {defense.status !== "scheduled" && (
        <div style={{ marginBottom: "1.5rem" }}>
          <Alert tone="info">
            {defense.archived
              ? "Votre soutenance a eu lieu et votre dossier de PFE a été archivé."
              : "Votre soutenance a eu lieu. L'administration finalise votre dossier."}
          </Alert>
        </div>
      )}

      <div className="detail-layout">
        <Card title="Date, heure et lieu">
          <div className="defense-card__when">
            <span className="defense-card__date">{formatDayText(defense.date)}</span>
            <strong>{defense.timeSlot?.startTime} – {defense.timeSlot?.endTime}</strong>
            <span>
              {defense.room?.name}
              {defense.room?.building ? ` (${defense.room.building})` : ""}
            </span>
          </div>
        </Card>

        <div className="stack">
          <Card title="Jury">
            <JuryList jury={defense.jury} />
          </Card>
          <Card title="Encadrant">
            <p><strong>{defense.supervisor}</strong></p>
          </Card>
        </div>
      </div>
    </>
  );
}