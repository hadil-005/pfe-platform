// =====================================================
// frontend/src/pages/admin/AdminResourcesPage.jsx
// "Salles et jurys": rooms, time slots and jury eligibility.
// The current view is kept in the address (?view=...).
// =====================================================

import { useSearchParams } from "react-router-dom";
import PageHeader from "../../components/ui/PageHeader.jsx";
import JuryManager from "../../components/resources/JuryManager.jsx";
import RoomsManager from "../../components/resources/RoomsManager.jsx";
import TimeSlotsManager from "../../components/resources/TimeSlotsManager.jsx";
import { RESOURCE_VIEWS } from "../../config/resources.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

const SUBTITLES = {
  rooms: "Les salles où les soutenances peuvent avoir lieu.",
  slots: "Les créneaux horaires disponibles pour les soutenances. Ils ne peuvent pas se chevaucher.",
  jury: "Les enseignants qui peuvent être membres ou présidents d'un jury.",
};

export default function AdminResourcesPage() {
  usePageTitle("Salles et jurys");

  const [searchParams, setSearchParams] = useSearchParams();
  const view = RESOURCE_VIEWS.find((item) => item.key === searchParams.get("view")) ?? RESOURCE_VIEWS[0];

  const selectView = (key) =>
    setSearchParams(key === RESOURCE_VIEWS[0].key ? new URLSearchParams() : new URLSearchParams({ view: key }));

  return (
    <>
      <PageHeader title="Salles et jurys" subtitle={SUBTITLES[view.key]} />

      <div className="stack">
        <div className="tabs" role="group" aria-label="Choisir une ressource">
          {RESOURCE_VIEWS.map((item) => (
            <button
              key={item.key}
              type="button"
              className="tab"
              aria-pressed={item.key === view.key}
              onClick={() => selectView(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {view.key === "rooms" && <RoomsManager />}
        {view.key === "slots" && <TimeSlotsManager />}
        {view.key === "jury" && <JuryManager />}
      </div>
    </>
  );
}