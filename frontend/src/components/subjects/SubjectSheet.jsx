// =====================================================
// frontend/src/components/subjects/SubjectSheet.jsx
// The specification sheet of a subject (read-only).
// =====================================================

import Card from "../ui/Card.jsx";

export default function SubjectSheet({ subject }) {
  return (
    <Card title="Fiche du sujet">
      <dl className="detail-list">
        <div><dt>Domaine</dt><dd>{subject.domain ?? "Non précisé"}</dd></div>
        <div><dt>Description</dt><dd>{subject.description}</dd></div>
        <div><dt>Problématique</dt><dd>{subject.problem}</dd></div>
        <div><dt>Objectifs et résultats attendus</dt><dd>{subject.objectives}</dd></div>
        <div>
          <dt>Technologies, outils ou méthodes</dt>
          <dd>
            {subject.technologies.length > 0 ? (
              <ul className="chips">
                {subject.technologies.map((tech) => <li key={tech} className="chip">{tech}</li>)}
              </ul>
            ) : (
              "Aucune"
            )}
          </dd>
        </div>
        {subject.prerequisites && (
          <div><dt>Compétences préalables</dt><dd>{subject.prerequisites}</dd></div>
        )}
        {subject.constraints && (
          <div><dt>Conditions particulières</dt><dd>{subject.constraints}</dd></div>
        )}
         {subject.maxStudents != null && (
          <div><dt>Étudiants pouvant être affectés</dt><dd>{subject.maxStudents}</dd></div>
        )}
      </dl>
    </Card>
  );
}