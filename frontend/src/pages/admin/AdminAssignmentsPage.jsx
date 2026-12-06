// =====================================================
// frontend/src/pages/admin/AdminAssignmentsPage.jsx
// "Affectations": three views (students, subjects, consistency).
// The current view is kept in the address (?view=...).
// =====================================================

import { useSearchParams } from "react-router-dom";
import PageHeader from "../../components/ui/PageHeader.jsx";
import ConsistencyCheck from "../../components/assignments/ConsistencyCheck.jsx";
import StudentsReport from "../../components/assignments/StudentsReport.jsx";
import SubjectsOverview from "../../components/assignments/SubjectsOverview.jsx";
import { ADMIN_ASSIGNMENT_VIEWS } from "../../config/assignments.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";

const SUBTITLES = {
  students: "Qui est affecté, qui est en attente, qui n'a pas encore de sujet. Exportez l'état récapitulatif.",
  subjects: "Les sujets publiés, leurs encadrants et leurs étudiants. Repérez ceux sans candidature ou sans affectation.",
  consistency: "Contrôlez que les affectations, les candidatures et les sujets sont cohérents entre eux.",
};

export default function AdminAssignmentsPage() {
  usePageTitle("Affectations");

  const [searchParams, setSearchParams] = useSearchParams();
  const view = ADMIN_ASSIGNMENT_VIEWS.find((item) => item.key === searchParams.get("view"))
    ?? ADMIN_ASSIGNMENT_VIEWS[0];

  // Switching view clears the filters of the previous one
  const selectView = (key) =>
    setSearchParams(key === ADMIN_ASSIGNMENT_VIEWS[0].key ? new URLSearchParams() : new URLSearchParams({ view: key }));

  return (
    <>
      <PageHeader title="Affectations" subtitle={SUBTITLES[view.key]} />

      <div className="stack">
        <div className="tabs" role="group" aria-label="Choisir une vue">
          {ADMIN_ASSIGNMENT_VIEWS.map((item) => (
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

        {view.key === "students" && <StudentsReport />}
        {view.key === "subjects" && <SubjectsOverview />}
        {view.key === "consistency" && <ConsistencyCheck />}
      </div>
    </>
  );
}