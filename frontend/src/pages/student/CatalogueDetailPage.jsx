// =====================================================
// frontend/src/pages/student/CatalogueDetailPage.jsx
// One subject of the catalogue: the full sheet, the teacher, the places.
// A subject that is hidden, closed or unknown is simply "not available"
// (the backend answers 404 for all of them).
// =====================================================

import { useCallback } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import PlacesBadge from "../../components/catalogue/PlacesBadge.jsx";
import SubjectSheet from "../../components/subjects/SubjectSheet.jsx";
import { getCatalogueSubject } from "../../api/catalogue.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { STUDENT_ROUTES } from "../../config/catalogue.js";
import { useApiQuery } from "../../hooks/useApiQuery.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatDate } from "../../utils/format.js";

export default function CatalogueDetailPage() {
  const { id } = useParams();
  const location = useLocation();

  // Back to the catalogue with the filters the student had (only a plain "?..." is accepted)
  const savedSearch = location.state?.search;
  const backTo = `${STUDENT_ROUTES.catalogue}${
    typeof savedSearch === "string" && savedSearch.startsWith("?") ? savedSearch : ""
  }`;

  const fetcher = useCallback((signal) => getCatalogueSubject(id, signal), [id]);
  const { data, error, loading, reload } = useApiQuery(fetcher);

  usePageTitle(data?.subject?.title ?? "Sujet");

  if (loading && !data) return <div className="page-loading"><Spinner /></div>;

  if (error) {
    const notAvailable = error.status === 404;
    return (
      <>
        <PageHeader title={notAvailable ? "Sujet indisponible" : "Sujet"} />
        <Alert tone="error">
          {notAvailable
            ? "Ce sujet n'existe pas, n'est pas publié ou n'est plus ouvert aux candidatures."
            : toFrenchMessage(error)}
        </Alert>
        <div style={{ marginTop: "1rem", display: "flex", gap: "0.75rem" }}>
          {!notAvailable && <Button onClick={reload}>Réessayer</Button>}
          <Button as={Link} to={backTo} variant="secondary">Retour au catalogue</Button>
        </div>
      </>
    );
  }

  const { subject } = data;
  const taken = subject.maxStudents - subject.placesLeft;
  const percent = Math.round((taken / subject.maxStudents) * 100);

  return (
    <>
      <PageHeader
        title={subject.title}
        subtitle={subject.teacher ? `Encadré par ${subject.teacher.name}` : undefined}
        actions={<PlacesBadge placesLeft={subject.placesLeft} />}
      />

      <div className="stack">
        <div className="detail-layout">
          <SubjectSheet subject={subject} />

          <div className="stack">
            {subject.teacher && (
              <Card title="Enseignant encadrant">
                <p><strong>{subject.teacher.name}</strong></p>
                {subject.teacher.department && (
                  <p className="text-muted">{subject.teacher.department}</p>
                )}
              </Card>
            )}

            <Card title="Places disponibles">
              <div className="quota">
                <div className="quota__head">
                  <strong>{taken} étudiant{taken > 1 ? "s" : ""} sur {subject.maxStudents}</strong>
                  {subject.placesLeft === 0
                    ? <Badge tone="danger">Complet</Badge>
                    : <Badge tone="success">Ouvert</Badge>}
                </div>
                <div
                  className="quota__bar"
                  role="progressbar"
                  aria-label="Places occupées"
                  aria-valuemin={0}
                  aria-valuemax={subject.maxStudents}
                  aria-valuenow={taken}
                >
                  <div className="quota__fill" style={{ width: `${percent}%` }} />
                </div>
              </div>
              {subject.publishedAt && (
                <p className="text-muted">Publié le {formatDate(subject.publishedAt)}</p>
              )}
            </Card>

            <Card title="Candidature">
              <Alert tone="info">
                Le dépôt de candidature sera disponible très prochainement sur cette page.
              </Alert>
            </Card>
          </div>
        </div>

        <div>
          <Button as={Link} to={backTo} variant="ghost" icon={ArrowLeft}>
            Retour au catalogue
          </Button>
        </div>
      </div>
    </>
  );
}