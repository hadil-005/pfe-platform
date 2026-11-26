// =====================================================
// frontend/src/pages/PlaceholderPage.jsx
// Temporary page: replaced by the real page on its planned day.
// =====================================================

import PageHeader from "../components/ui/PageHeader.jsx";
import Card from "../components/ui/Card.jsx";
import Badge from "../components/ui/Badge.jsx";
import ProcessSteps from "../components/ui/ProcessSteps.jsx";

export default function PlaceholderPage({ title, day, showProcess = false }) {
  return (
    <>
      <PageHeader title={title} subtitle="Cette page est en cours de construction." />
      <div className="grid">
        <Card title="À venir">
          <p className="text-muted">Cette page sera construite au jour {day} du plan.</p>
          <div><Badge tone="warning">En construction</Badge></div>
        </Card>
        {showProcess && (
          <Card title="Déroulement du processus">
            <ProcessSteps />
          </Card>
        )}
      </div>
    </>
  );
}