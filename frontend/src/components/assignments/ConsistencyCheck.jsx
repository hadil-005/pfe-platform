// =====================================================
// frontend/src/components/assignments/ConsistencyCheck.jsx
// The consistency view: the administrator starts the check on demand
// (each run is recorded in the audit log) and reads the result.
// =====================================================

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import Alert from "../ui/Alert.jsx";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import Card from "../ui/Card.jsx";
import { getConsistencyReport } from "../../api/adminAssignments.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { CONSISTENCY_ADVICE, CONSISTENCY_ISSUES } from "../../config/assignments.js";
import { formatDateTime } from "../../utils/format.js";

export default function ConsistencyCheck() {
  const [report, setReport] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setRunning(true);
    setError("");
    try {
      setReport(await getConsistencyReport());
    } catch (caught) {
      setError(toFrenchMessage(caught));
    } finally {
      setRunning(false);
    }
  }

  const clean = report && report.issues.length === 0;

  return (
    <div className="stack">
      <Card title="Vérification de la cohérence des affectations">
        <p className="text-muted">
          Cette vérification compare les affectations, les candidatures et les sujets pour détecter
          toute incohérence (candidature non acceptée, sujet dépassant sa capacité, étudiant affecté
          deux fois…). Elle ne modifie jamais les données.
        </p>
        <div>
          <Button icon={ShieldCheck} onClick={run} disabled={running}>
            {running ? "Vérification en cours…" : report ? "Relancer la vérification" : "Lancer la vérification"}
          </Button>
        </div>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}

      {report && (
        <>
          <p className="text-muted" aria-live="polite">
            Vérifié le {formatDateTime(report.checkedAt)} — {report.summary.assignmentsChecked} affectation
            {report.summary.assignmentsChecked > 1 ? "s" : ""} contrôlée
            {report.summary.assignmentsChecked > 1 ? "s" : ""}.
          </p>

          {clean ? (
            <Alert tone="success">Aucune incohérence détectée : les données sont cohérentes.</Alert>
          ) : (
            <>
              <Alert tone={report.summary.errors > 0 ? "error" : "warning"}>
                {report.summary.errors} erreur{report.summary.errors > 1 ? "s" : ""} et{" "}
                {report.summary.warnings} avertissement{report.summary.warnings > 1 ? "s" : ""} détecté
                {report.issues.length > 1 ? "s" : ""}. {CONSISTENCY_ADVICE}
              </Alert>

              <div className="table-wrap" role="region" aria-label="Tableau de données" tabIndex={0}>
                <table className="table">
                  <caption className="sr-only">Incohérences détectées</caption>
                  <thead>
                    <tr>
                      <th scope="col">Gravité</th>
                      <th scope="col">Problème</th>
                      <th scope="col">Étudiant</th>
                      <th scope="col">Sujet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.issues.map((issue, index) => {
                      const info = CONSISTENCY_ISSUES[issue.type];
                      return (
                        <tr key={`${issue.type}-${index}`}>
                          <td>
                            <Badge tone={issue.severity === "error" ? "danger" : "warning"}>
                              {issue.severity === "error" ? "Erreur" : "Avertissement"}
                            </Badge>
                          </td>
                          <td>
                            <strong>{info?.title ?? issue.type}</strong>
                            {info && <div className="text-muted">{info.explanation}</div>}
                          </td>
                          <td>
                            {issue.student ?? "—"}
                            {issue.studentNumber && <div className="text-muted">N° {issue.studentNumber}</div>}
                          </td>
                          <td>{issue.subject ?? "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}